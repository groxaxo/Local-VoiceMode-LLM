"""Check the shipped privacy defaults without contacting providers or recording."""
import os
from pathlib import Path
import subprocess

import pytest


ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize("archive", [None, "0", "1"])
def test_playback_archiving_requires_opt_in(tmp_path, archive):
    for name in ("afplay", "ffplay", "curl", "ffmpeg"):
        script = tmp_path / name
        script.write_text("""#!/usr/bin/env bash
case "${0##*/}" in
    curl) printf RIFF > "$TTS_OUTPUT"; printf 200 ;;
    ffmpeg) touch "$HOME/archived" ;;
esac
""")
        script.chmod(0o755)
    env = {"HOME": str(tmp_path), "PATH": f"{tmp_path}:{os.environ['PATH']}",
           "TTS_OUTPUT": str(tmp_path / "reply.wav")}
    if archive is not None:
        env["TALK_AUDIO_ARCHIVE"] = archive
    subprocess.run(["bash", str(ROOT / "service/tts.sh"), "Hello", "en"],
                   check=True, env=env, timeout=10)
    assert (tmp_path / "archived").exists() == (archive == "1")


def test_microphone_archive_and_merge_are_opt_in():
    talk = (ROOT / "service/talk.sh").read_text()
    assert 'TALK_AUDIO_ARCHIVE:-1' not in talk
    assert 'TALK_AUDIO_ARCHIVE:-0' in talk


def test_native_speech_services_bind_to_loopback():
    installer = ROOT / "scripts/install.d"
    assert "<key>PARAKEET_HOST</key><string>127.0.0.1</string>" in (installer / "30-parakeet.sh").read_text()
    assert "Environment=PARAKEET_HOST=127.0.0.1" in (installer / "91-services.sh").read_text()


def test_libra_profile_uses_local_nina_without_cloud_auth(tmp_path):
    client = tmp_path / "curl"
    client.write_text("""#!/usr/bin/env python3
import sys, json
from pathlib import Path
args = sys.argv[1:]
assert "http://127.0.0.1:18892/v1/audio/speech" in args
assert not any(arg.startswith("Authorization:") for arg in args)
body = json.loads(args[args.index("-d") + 1])
assert body == {"input":"Hello", "model":"Ekam/Libra-TTS", "voice":"nina", "response_format":"wav"}
Path(args[args.index("-o") + 1]).write_bytes(b"RIFF")
print("200", end="")
""")
    client.chmod(0o755)
    env = {"HOME": str(tmp_path), "PATH": f"{tmp_path}:{os.environ['PATH']}",
           "TTS_ENGINE": "libra", "TTS_NO_PLAY": "1", "OPENAI_API_KEY": "unused",
           "TTS_OUTPUT": str(tmp_path / "reply.wav")}
    result = subprocess.run(["bash", str(ROOT / "service/tts.sh"), "Hello", "en"],
                            env=env, text=True, capture_output=True, timeout=10)
    assert result.returncode == 0, result.stderr
    assert Path(result.stdout.strip()).read_bytes() == b"RIFF"
