<h1 align="center">Local VoiceMode LLM</h1>

<p align="center">
  <strong>Talk to your coding agent. Hear the reply in a local voice.</strong><br>
  Speech recognition and synthesis run on your CPU by default, leaving GPU memory available for your model.
</p>

<p align="center">
  <a href="#voice-studio">Voice studio</a> ·
  <a href="#installation-modes">Install</a> ·
  <a href="#docker">Docker</a> ·
  <a href="#supported-agents">Agents</a> ·
  <a href="#documentation">Documentation</a>
</p>

<p align="center">
  <a href="https://github.com/groxaxo/Local-VoiceMode-LLM/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/groxaxo/Local-VoiceMode-LLM/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/groxaxo/Local-VoiceMode-LLM/actions/workflows/windows-release.yml"><img alt="Windows build" src="https://github.com/groxaxo/Local-VoiceMode-LLM/actions/workflows/windows-release.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-e94918"></a>
</p>

[![Voice studio with Supertonic and Parakeet connected, showing the script editor and audio preview](img/voice-studio.jpg)](#voice-studio)

Use your voice with Claude Code, OpenCode, OpenClaw, Hermes Agent, Codex or Ollama. Local speech works without an API key. Choose [macOS or Linux](#public-repository-macos-or-linux), [Windows](#windows-powershell) or [Docker](#docker).

## Voice studio

Generate a WAV with Supertonic, then check what Parakeet hears. The studio includes a [four-second sample](frontend/assets/sample.wav) you can play before starting either engine.

From the cloned repository, start the studio and both speech services on CPU with Docker Compose.

```bash
docker compose -f docker-compose.yml -f docker-compose.cpu.yml up -d --build
```

Open [localhost:7862](http://localhost:7862). The first run downloads the models.

1. In **Text to speech**, choose a voice and language, adjust the speed, then click **Generate speech** or press **⌘ Enter** / **Ctrl Enter**.
2. Play, seek or download the generated WAV. The orange visualizer follows playback.
3. Switch to **Speech to text**, select **Use speech preview** and click **Transcribe**. You can also drop in a file or record from your microphone.

The browser asks for microphone access only when you select **Record audio**. Use localhost or HTTPS for recording. Audio is sent to the configured transcription service when you click **Transcribe**.

<details>
<summary>Already running the speech services? Launch just the dashboard.</summary>

Use Python 3.11 or later in a virtual environment.

```bash
python -m pip install -r frontend/requirements.txt
python -m uvicorn frontend.server:app --host 127.0.0.1 --port 7862
```

The dashboard defaults to Supertonic on port 8766 and Parakeet on port 5093. Set `SUPERTONIC_URL` and `PARAKEET_URL` before starting the server to change the endpoints. See [Docker deployment](docs/DOCKER.md) for container networking and GPU options.

</details>

## Local speech services

| Stage | Default backend | Port | Compute |
|---|---|---:|---|
| Voice activity detection | Silero VAD | — | CPU |
| Speech-to-text | Parakeet TDT 0.6B v3, ONNX | `5093` | CPU by default |
| Text-to-speech | Supertonic 3, public ONNX | `8766` | CPU by default |
| Dashboard | FastAPI + static HTML | `7862` | CPU |

CPU is the default even on NVIDIA hosts. Native CUDA requires `./setup.sh --gpu`.
For container inference, use [`Dockerfile.cpu`](Dockerfile.cpu) or explicitly select
[`Dockerfile.gpu`](Dockerfile.gpu). Both provide `supertonic` and `parakeet` targets;
see the [CPU/GPU Docker commands](docs/DOCKER.md#cpu-and-optional-gpu-inference).

No API key is required for local speech. The built-in clients use local Supertonic by default, even when an xAI key is present. Choose a hosted engine explicitly or set `TTS_ALLOW_XAI_FALLBACK=1` with an xAI key to allow sending reply text to xAI after local synthesis fails. Custom endpoints and `TTS_SH` overrides control their own routing.

Audio archives are off by default. On Unix, set `TALK_AUDIO_ARCHIVE=1` before starting a conversation to keep local microphone and playback clips under `~/.talk-audio` with FFmpeg.

## Highlights

- Real VAD-driven microphone turns—no simulated transcript or fake playback.
- Local Parakeet transcription through an OpenAI-compatible endpoint.
- Local Supertonic speech by default, with optional Qwen3-TTS, NeuTTS, Inflect, Inworld, OpenAI-compatible, xAI, and IndexTTS paths.
- Automatic listen-after-speak, stop phrases, configurable silence detection, device selection, and optional barge-in.
- Shared agent skill for Claude Code, OpenCode, OpenClaw, Hermes, and Codex.
- Optional Ollama conversation loop and browser dashboard.
- Optional AI Sentence Tagger / AI Voice Studio bridge for the verified 26-voice xAI and 30-voice Gemini catalogs.
- Public native installation, authenticated private-fork installation, fully local operation, hosted hybrid operation, and hardened Docker deployment.
- Deterministic local validation; GitHub Actions are not required as a release gate.

## Installation modes

### Public repository: macOS or Linux

```bash
git clone https://github.com/groxaxo/Local-VoiceMode-LLM.git
cd Local-VoiceMode-LLM
chmod +x setup.sh
./setup.sh
```

Non-interactive CPU installation:

```bash
./setup.sh --cpu
```

### Private fork or internal mirror

GitHub CLI:

```bash
gh auth login
gh repo clone OWNER/PRIVATE-VOICE-REPO
cd PRIVATE-VOICE-REPO
./setup.sh
```

SSH:

```bash
git clone git@github.com:OWNER/PRIVATE-VOICE-REPO.git
cd PRIVATE-VOICE-REPO
./setup.sh
```

Do not put GitHub tokens in clone URLs, scripts, Dockerfiles, image labels, or build arguments.

### Windows PowerShell

```powershell
git clone https://github.com/groxaxo/Local-VoiceMode-LLM.git
cd Local-VoiceMode-LLM
.\setup.ps1
```

Recommended prerequisites:

```powershell
winget install --id Git.Git
winget install --id Python.Python.3.12
winget install --id Microsoft.VCRedist.2015+.x64
winget install --id Gyan.FFmpeg
```

Graphical selector and service manager:

```powershell
.\windows\VoiceModeManager.ps1
```

See [Windows setup](docs/windows.md).

## Docker

The repository provides two separate targets so a normal dashboard build does not pull the large audio/VAD dependency stack.

### Cross-platform dashboard

```bash
docker compose up -d --build dashboard
```

Open `http://127.0.0.1:7862`.

The dashboard connects to host or network services and does not require microphone access:

```text
Supertonic -> http://host.docker.internal:8766
Parakeet   -> http://host.docker.internal:5093
```

Override with `DOCKER_SUPERTONIC_URL` and `DOCKER_PARAKEET_URL`.

### Linux host-audio container

```bash
cp .env.example .env
chmod 600 .env
export AUDIO_GID="$(getent group audio | cut -d: -f3)"

docker compose \
  -f docker-compose.yml \
  -f docker-compose.audio.yml \
  --profile audio \
  up -d --build audio
```

Inspect devices:

```bash
docker compose \
  -f docker-compose.yml \
  -f docker-compose.audio.yml \
  exec audio bash /app/service/talk.sh devices
```

The audio image includes CPU PyTorch, Silero VAD, ONNX Runtime, PortAudio, ALSA/Pulse utilities, ffmpeg, and the same mandatory xAI sentence-safety wrapper used by native Unix.

Dashboard and audio containers share configuration and model-cache volumes. Their default identity is `10001:10001`; keep `APP_UID` and `APP_GID` identical across both targets. Override them only when a host bind mount or user-owned Pulse/PipeWire socket requires it, then rebuild both targets.

Native installation remains recommended for macOS and Windows microphone/audio because Docker Desktop does not expose CoreAudio or Windows audio like a native process.

The supplied Compose stack binds to loopback, runs non-root, drops capabilities, enables `no-new-privileges`, uses read-only root filesystems, and persists configuration and model caches in named volumes.

Private/public source builds, BuildKit SSH and token secrets, Linux audio, Pulse/PipeWire overrides, privacy modes, provider bridges, public exposure, and validation are covered in [Docker deployment](docs/DOCKER.md).

## Private/local versus hybrid operation

### Fully private/local

```text
microphone -> Silero VAD -> local Parakeet -> local agent/LLM
           -> local Supertonic/Qwen/NeuTTS -> playback
```

Recommended baseline:

```bash
export STT_ENGINE=local
export STT_URL=http://127.0.0.1:5093/v1/audio/transcriptions
export STT_MODEL=parakeet-tdt-0.6b-v3
export TTS_ENGINE=supertonic
export SUPERTONIC_URL=http://127.0.0.1:8766
export TTS_QUALITY=normal
```

Do not configure hosted-provider keys in this mode.

### Hybrid or non-private provider path

Remote STT sends recorded audio to the selected endpoint. Remote TTS sends reply text. The xAI/Google companion bridge sends directed text to the provider configured by its companion service.

Choose this mode when provider-specific voices or inference offload matter more than keeping all speech data local.

## Quick verification

After native setup:

```bash
~/.config/opencode/skills/talk/talk.sh status
~/.config/opencode/skills/talk/talk.sh devices
~/.config/opencode/skills/talk/talk.sh listen
```

One-way notification:

```bash
TALK_AUTO_LISTEN=0 \
~/.config/opencode/skills/talk/talk.sh speak \
  'The build completed successfully.'
```

## Conversation protocol

Initial turn:

```bash
transcript="$(talk.sh listen)"
```

Subsequent turns:

```bash
transcript="$(talk.sh speak 'Assistant reply')"
```

With `TALK_AUTO_LISTEN=1`, `speak` synthesizes and plays the reply, emits the ready cue, records the next turn, transcribes it, and prints the next transcript to stdout. On Unix a spoken stop phrase returns `__TALK_STOP__`. Silence and failed captures are retried.

Do not call `listen` again after `speak`; that opens a duplicate recording cycle.

## Supported agents

| Agent | Installed skill path |
|---|---|
| Claude Code | `~/.claude/skills/talk/` |
| OpenCode CLI | `~/.config/opencode/skills/talk/` |
| OpenClaw | `~/.openclaw/skills/talk/` |
| Hermes Agent | `~/.hermes/skills/talk/` |
| Codex | `~/.codex/skills/talk/` |

The canonical agent contract is [`skill/SKILL.md`](skill/SKILL.md).

## TTS choices

| Path | Location | Selection |
|---|---|---|
| Supertonic 3 | public ONNX CPU (CUDA opt-in) | `TTS_ENGINE=supertonic` |
| Libra Nina | separately installed loopback server on port 18892 | `TTS_ENGINE=libra` |
| Supertonic 2 | local ONNX, `:8880` | `TTS_ENGINE=supertonic` plus alternate URL |
| Qwen3-TTS | local MLX service | `TTS_ENGINE=qwen` or `qwen-lazy` |
| NeuTTS | local GGUF service | `TTS_ENGINE=neutts` |
| Inflect Nano | local, English only | `TTS_ENGINE=inflect` |
| OpenAI-compatible TTS | LAN or hosted | `TTS_ENGINE=openai` |
| Inworld | hosted | `TTS_ENGINE=inworld` |
| Direct xAI | hosted, sentence-tagged | `TTS_ENGINE=xai` |
| IndexTTS | Windows CUDA service | `TTS_ENGINE=indextts` in `talk.ps1` |
| AI Sentence Tagger / Voice Studio | local companion; xAI or Google synthesis | override `TTS_SH` |

Exact Unix fallback order, credentials, and provider limits are in [Providers](docs/providers.md).

## Optional xAI speech

Every xAI request made by the Unix runtime must prove that every segmented sentence has at least one valid xAI speech tag:

```json
{
  "sentence_count": 2,
  "tagged_sentence_count": 2,
  "untagged_sentence_indexes": []
}
```

This is a hard pre-provider gate:

1. Segment every sentence.
2. Optionally use an OpenAI-compatible local model for contextual direction.
3. Validate each returned row independently.
4. Deterministically repair missing, malformed, unknown-tag, unbalanced, or source-rewriting rows.
5. Verify explicit N/N proof.
6. Only then construct the xAI request.

The same rule protects direct `TTS_ENGINE=xai`, xAI reached after another backend fails, and the optional AI Sentence Tagger / AI Voice Studio bridge. If the proof is incomplete, xAI is not contacted.

```text
Input:  Hello. Are you there?
Output: <emphasis>Hello.</emphasis> <higher-pitch>Are you there?</higher-pitch>
```

See [Mandatory xAI sentence tagging](docs/xai-sentence-tagging.md).

## Verified xAI and Google voices

The optional companion bridge reuses AI Sentence Tagger or AI Voice Studio instead of duplicating provider catalogs in shell code.

| Provider | Built-in voices | Default | Direction semantics | VoiceMode output |
|---|---:|---|---|---|
| xAI | 26 | `eve` | fixed 14 inline + 13 wrapping tags | WAV 48 kHz |
| Google Gemini | 30 | `Kore` | 16 common examples plus creative English direction | WAV 24 kHz |

Install the bridge natively:

```bash
bash integrations/ai-sentence-tagger/install.sh
```

Use Google:

```bash
export TTS_SH="$HOME/.config/opencode/ai-tts-provider/tts-provider.sh"
export AI_TTS_URL=http://127.0.0.1:8000
export AI_TTS_PROVIDER=google
export AI_TTS_VOICE=Kore

talk.sh speak 'The deployment completed.'
```

The bridge requests complete annotations and refuses audio unless every sentence is independently proven tagged.

See [AI provider bridge](integrations/ai-sentence-tagger/README.md).

## Runtime architecture

```text
Microphone
   │
   ▼
Silero VAD ──► PCM WAV ──► Parakeet STT :5093
                                  │
                                  ▼
                         Agent / local LLM
                                  │
                                  ▼
                   talk.sh / talk.ps1 orchestrator
                         │                 │
                         ▼                 ▼
                service/tts.sh       optional TTS_SH bridge
                safety wrapper              │
                  │       │                  │
                  ▼       ▼                  │
          local/remote   tagged xAI          │
            backends                          │
                  └──────────────┬────────────┘
                                 ▼
                              playback
                                 │
                                 ▼
                            next user turn
```

Detailed recorder coordinates, pre-warmed microphone behavior, barge-in, service boundaries, and platform differences are in [Architecture](docs/architecture.md).

## Configuration

Scripts read the environment of the launching process. They do not automatically source `.env.example`.

Important variables:

| Variable | Purpose |
|---|---|
| `STT_ENGINE` | Unix STT route, `local` by default, with `remote` and `xai` available |
| `STT_URL` / `STT_MODEL` | Local transcription endpoint and model |
| `TTS_ENGINE` | Primary backend selection through the safety wrapper |
| `TTS_SH` | Unix implementation override for the companion bridge |
| `TTS_TAG_MODE` | xAI tag mode: `auto`, `llm`, or `deterministic` |
| `TTS_TAGGER_URL` / `TTS_TAGGER_MODEL` | Optional OpenAI-compatible direction model |
| `SUPERTONIC_URL` / `SUPERTONIC_VOICE` | Local TTS endpoint and voice |
| `VAD_THRESHOLD` | Speech sensitivity |
| `VAD_MIN_SILENCE_MS` | Silence required to close a turn |
| `MIC_QUERY` | Input-device name substring |
| `TALK_AUTO_LISTEN` | Reopen the microphone after playback |
| `TALK_PRE_RECORD` | Default `0` finishes playback before opening the mic. Set to `1` to prepare the mic before playback and activate it after the cue. |
| `TALK_BARGE_IN` | Interrupt playback when speech is detected |
| `TALK_STOP_PHRASES` | Pipe-separated commands that match the complete transcribed utterance |

Start from [`.env.example`](.env.example).

## Validation

```bash
python -m pip install -r requirements-test.txt
python -m compileall -q service frontend tests integrations
python -m pytest -q
git ls-files -z -- '*.sh' | xargs -0 -n1 bash -n
bash tests/test_setup_static.sh
docker compose config
# The audio profile requires the .env file described in the Docker setup above.
docker compose -f docker-compose.yml -f docker-compose.audio.yml --profile audio config
```

Deterministic tests inspect the exact outbound xAI payload and verify one valid, source-preserving tag per sentence before the fake provider is called.

Physical microphone, speaker, model downloads, service managers, and paid-provider requests remain host-specific smoke tests.

## Documentation

| Guide | Contents |
|---|---|
| [Documentation index](docs/README.md) | complete guide map |
| [Installation](docs/installation.md) | native setup, services, upgrades, uninstall |
| [Docker deployment](docs/DOCKER.md) | dashboard/audio images, private/public builds, privacy and exposure |
| [Mandatory xAI tagging](docs/xai-sentence-tagging.md) | N/N invariant and local LLM direction |
| [Windows](docs/windows.md) | PowerShell orchestrator and manager |
| [Architecture](docs/architecture.md) | runtime design and data flow |
| [Providers](docs/providers.md) | engines, credentials, bridge, and fallback policy |
| [Troubleshooting](docs/troubleshooting.md) | diagnosis and recovery |
| [Benchmarks](benchmarks/README.md) | reproducible latency tests |

## Operational boundaries

- The default VAD/STT/TTS path stays local.
- Hosted providers receive audio or reply text according to the selected route.
- Barge-in is acoustic detection, not echo cancellation; prefer headphones when speakers bleed into the microphone.
- Windows and Unix orchestrators are separate implementations.
- Strict direct-xAI and companion-bridge enforcement is wired into Unix/macOS paths.
- Docker dashboard mode is cross-platform; direct container audio is Linux-only.
- Never commit API credentials or include them in prompts, logs, images, or issue reports.

## License

[MIT](LICENSE) covers the project code. Third-party models and dependencies retain their own licenses.

## Optional Apple Silicon MLX STT

ONNX CPU remains the default. Tested optional 8-bit GPU speech recognition:

```bash
./setup.sh --stt-backend=parakeet-mlx
# Or choose Bark Pro:
./setup.sh --stt-backend=bark-mlx
```

Both use the existing transcription API and accept the legacy Parakeet model
alias. They measured 1.16 GiB peak active GPU allocations and about 1.55 GiB
including sampled allocator cache on the M5 in the 4–300 second tests. See
[installation, measured memory and native acceptance](docs/macos-mlx-stt.md).
These are STT options; Supertonic continues to use public ONNX TTS.

### Optional local Bark and Libra profile

On Apple Silicon, select Bark during interactive setup or use `./setup.sh --stt-backend=bark-mlx`. Leave off `--cpu` when requesting Apple GPU transcription. Speech synthesis remains on Supertonic CPU unless you choose another engine.

If a local Libra service is already running at `http://127.0.0.1:18892/v1/audio/speech`, try the following after setup.

```bash
STT_MODEL=bark-pro-mlx8 TTS_ENGINE=libra LIBRA_TTS_VOICE=nina \
  ~/.config/opencode/skills/talk/talk.sh speak "Hello, how can I help?"
```

The optional client requests a buffered WAV from the local service. It sends no provider credentials and stops if the service is unavailable. The installer does not install Libra or start its server.
