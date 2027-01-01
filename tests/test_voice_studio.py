"""Studio checks run without installed speech models, hardware or host services."""
from io import BytesIO
import wave

import httpx
import pytest
from fastapi.testclient import TestClient

from frontend import server


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setattr(server, "CONFIG_FILE", tmp_path / "studio.json")
    monkeypatch.setattr(server, "SYSTEMD_USER_DIR", tmp_path / "units")
    monkeypatch.setattr(server, "VOICES_DIR", tmp_path / "voices")
    monkeypatch.setattr(server, "SUPERTONIC_URL", "http://tts")
    monkeypatch.setattr(server, "PARAKEET_URL", "http://stt")
    with TestClient(server.app) as studio:
        yield studio


def backend(monkeypatch, handler):
    original = httpx.AsyncClient
    monkeypatch.setattr(
        server.httpx, "AsyncClient",
        lambda **kwargs: original(transport=httpx.MockTransport(handler), **kwargs),
    )


def test_studio_assets_and_builtin_sample(client):
    page = client.get("/")
    assert "Voice studio" in page.text
    for filename in ("studio.css", "studio.js", "player.js", "mark.svg"):
        response = client.get("/assets/" + filename)
        assert response.status_code == 200
        assert len(response.content) > 100
    sample = client.get("/assets/sample.wav")
    with wave.open(BytesIO(sample.content)) as wav:
        assert wav.getnchannels() == 1 and wav.getframerate() == 44100
        assert 4 < wav.getnframes() / wav.getframerate() < 5
    assert len(client.get("/api/voices").json()["voices"]) == 10


def test_installed_voice_styles(client):
    server.VOICES_DIR.mkdir()
    for name in ("F4.json", "F4.bin", "M1.json", "ignore.txt"):
        (server.VOICES_DIR / name).touch()
    assert client.get("/api/voices").json() == {"voices": ["F4", "M1"]}


@pytest.mark.parametrize("status,ready", [(404, True), (503, False), (200, False)])
def test_unready_backend_never_shows_green(client, monkeypatch, status, ready):
    def respond(request):
        if request.url.host == "stt":
            return httpx.Response(status, json={"ready": ready})
        return httpx.Response(200, json={"ready": True})
    backend(monkeypatch, respond)
    assert client.get("/api/status").json() == {"supertonic": True, "parakeet": False}


def test_upstream_error_is_not_an_audio_download(client, monkeypatch):
    backend(monkeypatch, lambda _: httpx.Response(422, json={"detail": "Unsupported voice"}))
    response = client.post("/api/tts", json={"input": "Hello"})
    assert response.status_code == 422
    assert "Unsupported voice" in response.json()["detail"]


def test_disconnected_services(client, monkeypatch):
    def offline(request):
        raise httpx.ConnectError("unavailable")
    backend(monkeypatch, offline)
    assert not any(client.get("/api/status").json().values())
    assert client.post("/api/tts", json={"input": "Hello"}).status_code == 502
    assert client.post("/api/stt", files={"file": ("test.wav", b"123")}).status_code == 502


def test_wav_round_trip(client, monkeypatch):
    audio = client.get("/assets/sample.wav").content

    def respond(request):
        if request.url.host == "tts":
            assert request.url.path == "/v1/audio/speech"
            return httpx.Response(200, content=audio, headers={"Content-Type": "audio/wav"})
        assert request.url.path == "/v1/audio/transcriptions"
        assert audio in request.content
        return httpx.Response(200, json={"text": "Round trip"})

    backend(monkeypatch, respond)
    speech = client.post("/api/tts", json={"input": "Round trip"})
    assert speech.headers["content-type"] == "audio/wav"
    assert speech.content == audio
    result = client.post("/api/stt", files={"file": ("test.wav", speech.content)})
    assert result.json()["text"] == "Round trip"


def test_settings_without_systemd(client):
    assert client.get("/api/config").json()["can_restart"] is False
    assert not server.CONFIG_FILE.exists()
    assert client.post("/api/config", json={"vad_threshold": .65}).json()["saved"]
    assert client.get("/api/config").json()["vad_threshold"] == .65
    assert client.post("/api/config", json={"use_gpu_parakeet": True}).status_code == 409
    assert not server.SYSTEMD_USER_DIR.exists()


@pytest.mark.parametrize("succeeds", [True, False])
def test_only_installed_services_restart_and_failed_changes_are_reverted(client, monkeypatch, succeeds):
    from unittest.mock import AsyncMock

    service = "opencode-supertonic"
    server.SYSTEMD_USER_DIR.mkdir()
    (server.SYSTEMD_USER_DIR / (service + ".service")).touch()
    monkeypatch.setattr(server.shutil, "which", lambda _: "/usr/bin/systemctl")
    restart = AsyncMock(side_effect=[succeeds, True])
    monkeypatch.setattr(server, "restart_service", restart)
    assert client.get("/api/config").json()["managed_services"] == [service]
    assert client.post("/api/config", json={"use_gpu_parakeet": True}).status_code == 409
    restart.assert_not_called()
    result = client.post("/api/config", json={"use_gpu_supertonic": True}).json()
    assert result["saved"] is succeeds
    assert server.read_config()["use_gpu_supertonic"] is succeeds
    override = server.SYSTEMD_USER_DIR / (service + ".service.d") / "gpu-override.conf"
    if succeeds:
        assert "Environment=SUPERTONIC_ORT_BACKEND=cuda" in override.read_text()
        restart.assert_awaited_once_with(service)
    else:
        assert not override.exists()
        assert restart.await_count == 2
