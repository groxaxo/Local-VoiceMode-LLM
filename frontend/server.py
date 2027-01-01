"""
Local VoiceMode studio — FastAPI proxy server on :7862.

Routes:
  GET  /                      → index.html
  GET  /api/voices            → list available Supertonic voices
  GET  /api/status            → health of Supertonic + Parakeet
  POST /api/tts               → proxy to Supertonic :8766
  POST /api/stt               → proxy to Parakeet :5093
  GET  /api/config            → read frontend-config.json (VAD + GPU settings)
  POST /api/config            → write config, restart services if GPU changed
"""

import json
import os
import shutil
import asyncio
from pathlib import Path
from typing import Optional

import httpx
from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, StreamingResponse, JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# ── Paths ─────────────────────────────────────────────────────────────────────
HOME = Path.home()
VOICES_DIR = HOME / ".config/opencode/supertonic-tts/assets/supertonic-3/voice_styles"
CONFIG_FILE = HOME / ".config/opencode/frontend-config.json"
SYSTEMD_USER_DIR = HOME / ".config/systemd/user"
FRONTEND_DIR = Path(__file__).parent

SUPERTONIC_URL = os.getenv("SUPERTONIC_URL", "http://127.0.0.1:8766")
PARAKEET_URL = os.getenv("PARAKEET_URL", "http://127.0.0.1:5093")

DEFAULT_CONFIG = {
    "vad_threshold": 0.5,
    "vad_min_silence_ms": 500,
    "vad_pre_speech_ms": 800,
    "vad_max_duration_s": 30,
    "use_gpu_supertonic": False,
    "use_gpu_parakeet": False,
}

# ── App ───────────────────────────────────────────────────────────────────────
app = FastAPI(title="Local VoiceMode studio")
app.mount("/assets", StaticFiles(directory=FRONTEND_DIR / "assets"), name="assets")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Config helpers ─────────────────────────────────────────────────────────────
def read_config() -> dict:
    if CONFIG_FILE.exists():
        try:
            return {**DEFAULT_CONFIG, **json.loads(CONFIG_FILE.read_text())}
        except Exception:
            pass
    return dict(DEFAULT_CONFIG)


def write_config(cfg: dict):
    CONFIG_FILE.parent.mkdir(parents=True, exist_ok=True)
    CONFIG_FILE.write_text(json.dumps(cfg, indent=2))


def write_systemd_override(service: str, env_key: str, value: str):
    drop_in_dir = SYSTEMD_USER_DIR / f"{service}.service.d"
    drop_in_dir.mkdir(parents=True, exist_ok=True)
    override = drop_in_dir / "gpu-override.conf"
    override.write_text(f"[Service]\nEnvironment={env_key}={value}\n")


async def restart_service(service: str) -> bool:
    try:
        proc = await asyncio.create_subprocess_exec(
            "systemctl", "--user", "daemon-reload",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        await proc.communicate()

        proc = await asyncio.create_subprocess_exec(
            "systemctl", "--user", "restart", service,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        _, stderr = await proc.communicate()
        if proc.returncode != 0:
            print(f"[restart] {service} failed: {stderr.decode()}")
            return False
        return True
    except Exception as e:
        print(f"[restart] exception for {service}: {e}")
        return False


# ── Routes ────────────────────────────────────────────────────────────────────
@app.get("/", response_class=HTMLResponse)
async def index():
    html_file = FRONTEND_DIR / "index.html"
    if not html_file.exists():
        raise HTTPException(status_code=404, detail="index.html not found")
    return HTMLResponse(html_file.read_text())


@app.get("/api/voices")
async def get_voices():
    voices = []
    if VOICES_DIR.exists():
        for f in sorted(VOICES_DIR.iterdir()):
            if f.suffix in {".bin", ".json"} and f.stem not in voices:
                voices.append(f.stem)
    if not voices:
        voices = ["M1", "M2", "M3", "M4", "M5", "F1", "F2", "F3", "F4", "F5"]
    return {"voices": voices}


@app.get("/api/status")
async def get_status():
    async with httpx.AsyncClient(timeout=3.0) as client:
        async def ready(url):
            try:
                response = await client.get(f"{url}/health")
                if response.status_code != 200:
                    return False
                payload = response.json()
                return isinstance(payload, dict) and payload.get("ready", True) is True
            except (httpx.HTTPError, ValueError):
                return False

        tts, stt = await asyncio.gather(ready(SUPERTONIC_URL), ready(PARAKEET_URL))
    return {"supertonic": tts, "parakeet": stt}


@app.exception_handler(httpx.RequestError)
async def backend_unavailable(request, exc):
    name = "Supertonic" if request.url.path == "/api/tts" else "Parakeet"
    return JSONResponse(status_code=502, content={
        "detail": f"Can't reach {name}. Check that the service is running and try again."
    })


def upstream_error(response, service):
    try:
        detail = response.json().get("detail")
    except (ValueError, AttributeError):
        detail = None
    message = detail if isinstance(detail, str) else f"Request failed ({response.status_code})."
    return HTTPException(status_code=response.status_code, detail=f"{service} — {message[:240]}")


class TTSRequest(BaseModel):
    input: str
    voice: str = "F4"
    lang_code: Optional[str] = None
    total_steps: int = 8
    speed: float = 1.05
    response_format: str = "wav"
    stream: bool = False


@app.post("/api/tts")
async def proxy_tts(req: TTSRequest):
    payload = req.model_dump()
    payload["model"] = "supertonic"
    # Check the upstream status before the browser receives a 200 audio header.
    client = httpx.AsyncClient(timeout=60.0)
    try:
        request = client.build_request("POST", f"{SUPERTONIC_URL}/v1/audio/speech", json=payload)
        response = await client.send(request, stream=True)
        if response.status_code != 200:
            await response.aread()
            raise upstream_error(response, "Supertonic")
    except Exception:
        await client.aclose()
        raise

    async def stream_audio():
        try:
            async for chunk in response.aiter_bytes(chunk_size=8192):
                yield chunk
        finally:
            await response.aclose()
            await client.aclose()

    return StreamingResponse(stream_audio(), media_type=response.headers.get("content-type", "audio/wav"))


@app.post("/api/stt")
async def proxy_stt(
    file: UploadFile = File(...),
    model: str = Form(default="parakeet-tdt-0.6b-v3"),
):
    audio_bytes = await file.read()
    async with httpx.AsyncClient(timeout=60.0) as client:
        r = await client.post(
            f"{PARAKEET_URL}/v1/audio/transcriptions",
            files={"file": (file.filename or "audio.wav", audio_bytes, file.content_type or "audio/wav")},
            data={"model": model},
        )
    if r.status_code != 200:
        raise upstream_error(r, "Parakeet")
    return r.json()


def managed_services():
    if not shutil.which("systemctl"):
        return []
    return [
        name for name in ("opencode-parakeet-stt", "opencode-supertonic")
        if (SYSTEMD_USER_DIR / f"{name}.service").is_file()
    ]


@app.get("/api/config")
async def get_config():
    services = managed_services()
    return {**read_config(), "can_restart": bool(services), "managed_services": services}


@app.post("/api/config")
async def post_config(body: dict):
    old = read_config()
    new = {**old, **{key: body[key] for key in DEFAULT_CONFIG if key in body}}
    gpu = {
        "use_gpu_supertonic": ("opencode-supertonic", "SUPERTONIC_ORT_BACKEND", "cuda", "cpu"),
        "use_gpu_parakeet": ("opencode-parakeet-stt", "PARAKEET_USE_GPU", "true", "false"),
    }
    changes = [key for key in gpu if new[key] != old[key]]
    if any(type(new[key]) is not bool for key in changes):
        raise HTTPException(422, "GPU settings must be true or false.")
    if any(gpu[key][0] not in managed_services() for key in changes):
        raise HTTPException(409, "GPU controls require the corresponding Linux systemd user service.")

    restarted = []
    errors = []
    for key in changes:
        service, variable, enabled, disabled = gpu[key]
        path = SYSTEMD_USER_DIR / f"{service}.service.d" / "gpu-override.conf"
        previous = path.read_bytes() if path.exists() else None
        write_systemd_override(service, variable, enabled if new[key] else disabled)
        if await restart_service(service):
            restarted.append(service)
            continue

        # Never leave a failing GPU setting in place for the next boot.
        if previous is None:
            path.unlink(missing_ok=True)
        else:
            path.write_bytes(previous)
        new[key] = old[key]
        recovered = await restart_service(service)
        detail = "previous settings restored" if recovered else "check the service log"
        errors.append(f"{service} restart failed, {detail}")

    write_config(new)
    return {"saved": not errors, "restarted": restarted, "errors": errors}
