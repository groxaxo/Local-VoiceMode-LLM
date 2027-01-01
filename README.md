<h1 align="center">
  <img src="img/banner.png" width="100%" alt="Local VoiceMode LLM">
</h1>

<p align="center">
  <strong>Give your coding agent ears and a voice. Keep the GPU for the big brain.</strong>
</p>

<p align="center">
  <a href="#voice-studio">Try the studio</a> ·
  <a href="#installation-modes">Install</a> ·
  <a href="#supported-agents">Connect an agent</a> ·
  <a href="#runtime-architecture">Under the hood</a> ·
  <a href="docs/troubleshooting.md">Troubleshooting</a>
</p>

<p align="center">
  <a href="https://github.com/groxaxo/Local-VoiceMode-LLM/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/groxaxo/Local-VoiceMode-LLM/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/groxaxo/Local-VoiceMode-LLM/actions/workflows/windows-release.yml"><img alt="Windows build" src="https://github.com/groxaxo/Local-VoiceMode-LLM/actions/workflows/windows-release.yml/badge.svg?branch=main"></a>
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-e94918"></a>
</p>

Meet **Byte**, the little terminal in the headphones. Byte has been waiting for a sound check.

```text
     .--------.      you > Mic check. One, two...
   .' .------. '.
  [| | o    o | |]  byte > Three, four!
  [| |  \__/  | |]
   ' '--------' '          Sorry. Autocomplete.
      /______\
```

Ever explained a bug to a rubber duck and wished it could run the tests? Talk to Claude Code, OpenCode, OpenClaw, Hermes Agent, Codex or Ollama. **Local VoiceMode LLM** turns your speech into text for your agent and reads the reply back to you.

Speech runs on your CPU by default. **No speech API key required.** Your agent uses whichever model you configured. For a [fully local conversation](#fully-privatelocal), run the language model on your machine too.

| What would you like to do? | Start here |
|---|---|
| Hear the voice before installing anything | [Download the four-second WAV](https://raw.githubusercontent.com/groxaxo/Local-VoiceMode-LLM/main/frontend/assets/sample.wav) |
| Make the computer talk to itself | [Voice studio](#voice-studio) · [Docker](#docker) |
| Talk to a coding agent at your desk | [macOS or Linux](#public-repository-macos-or-linux) · [Windows](#windows-powershell) |
| Bring your own voice or model | [Speech engines](#tts-choices) · [Apple Silicon](#optional-apple-silicon-mlx-stt) · [Configuration](#configuration) |

## Voice studio

**Your first experiment takes one sentence.** Give Supertonic a line to read, then ask Parakeet to write down what it heard. You can do the whole round trip without opening a microphone.

[![Voice studio showing the orange audio visualizer, script editor and voice controls](img/voice-studio.jpg)](img/voice-studio.jpg)

With Git and Docker Compose installed, run these commands to start the studio and both speech engines on CPU.

```bash
git clone https://github.com/groxaxo/Local-VoiceMode-LLM.git
cd Local-VoiceMode-LLM
docker compose -f docker-compose.yml -f docker-compose.cpu.yml up -d --build
```

Open **[localhost:7862](http://localhost:7862)**. The first run downloads the models. While they warm up, press Play to hear the [built-in sample](frontend/assets/sample.wav).

1. **Give Byte a line.** In **Text to speech**, try `I fixed the bug. Now I have two.` Choose a voice and language, then click **Generate speech** or press <kbd>⌘</kbd> + <kbd>Enter</kbd> / <kbd>Ctrl</kbd> + <kbd>Enter</kbd>.
2. **Listen back.** Play the result or download the WAV. Try another voice or slow it down for dramatic effect.
3. **Check the punchline.** Switch to **Speech to text**, click **Use speech preview**, then **Transcribe**. Did Parakeet get the joke?

<details>
<summary>🎮 Bonus round · Can your speech engine pass the geek test?</summary>

Try these in **Text to speech**. Pick the matching language first, then send the preview to **Speech to text**. Compare the words and see what happens to the punctuation.

| Language | Paste this into the script editor |
|---|---|
| English | Six sleepy sysadmins silently swapped seven switches. |
| Spanish | ¿Quién dejó al pingüino programando en mi terminal? |
| French | Mon chat a marché sur le clavier et corrigé trois bugs. |

Extra credit if the cat opens a pull request.

</details>

You can also drop in a file or click **Record audio**. Recording requires microphone permission and localhost or HTTPS. Clicking **Transcribe** sends the selected audio to the configured transcription service.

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

Even on NVIDIA hosts, speech starts on CPU. To enable native CUDA on Linux, run `./setup.sh --gpu`.
For container inference, use [`Dockerfile.cpu`](Dockerfile.cpu) or explicitly select
[`Dockerfile.gpu`](Dockerfile.gpu). Both provide `supertonic` and `parakeet` targets.
See the [CPU/GPU Docker commands](docs/DOCKER.md#cpu-and-optional-gpu-inference).

No API key is required for local speech. The built-in clients use local Supertonic by default, even when an xAI key is present. Choose a hosted engine explicitly or set `TTS_ALLOW_XAI_FALLBACK=1` with an xAI key to allow sending reply text to xAI after local synthesis fails. Custom endpoints and `TTS_SH` overrides control their own routing.

Audio archives are off by default. On Unix, set `TALK_AUDIO_ARCHIVE=1` before starting a conversation to keep local microphone and playback clips under `~/.talk-audio` with FFmpeg.

## Highlights

- **Keep your hands on the keyboard.** Your agent speaks, plays a cue and listens for your next turn. Say `stop talk` to end the Unix loop.
- **Tune the pauses.** Adjust silence detection, choose a microphone or experiment with [barge-in](#configuration) if you want to interrupt a long answer.
- **Pick a voice.** Start with 10 Supertonic voices and 31 languages in the studio. Explore [other engines](#tts-choices) when you want a different sound.
- **Keep your tools.** Use the [shared agent skill](skill/SKILL.md), the [Ollama integration](integrations/ollama/), or the speech services directly.
- **Choose what leaves your machine.** [Local speech](#local-speech-services) is the default. [Hosted voices](#hybrid-or-non-private-provider-path) are optional.

## Installation modes

For a conversation through your computer’s microphone and speakers, start with the native installer. Check the [requirements](docs/installation.md#requirements) first. If you already cloned the repo for the studio, run the setup command from that checkout.

### Public repository: macOS or Linux

```bash
git clone https://github.com/groxaxo/Local-VoiceMode-LLM.git
cd Local-VoiceMode-LLM
chmod +x setup.sh
./setup.sh
```

Prefer a non-interactive CPU install? Run this instead of the interactive setup.

```bash
./setup.sh --cpu
```

### Windows PowerShell

<details>
<summary>First run on Windows? Install the prerequisites.</summary>

```powershell
winget install --id Git.Git
winget install --id Python.Python.3.12
winget install --id Microsoft.VCRedist.2015+.x64
winget install --id Gyan.FFmpeg
```

Open a new PowerShell window after installing Python.

</details>

```powershell
git clone https://github.com/groxaxo/Local-VoiceMode-LLM.git
cd Local-VoiceMode-LLM
.\setup.ps1
```

Prefer buttons? Open the graphical service manager.

```powershell
.\windows\VoiceModeManager.ps1
```

See [Windows setup](docs/windows.md).

### Private fork or internal mirror

<details>
<summary>Show GitHub CLI and SSH installation options</summary>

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

</details>

## Docker

For the studio and both speech engines together, use the [studio quick start](#voice-studio). If you already have the engines running, you can start just the dashboard.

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

<details>
<summary>Connect Linux audio devices, check permissions and share model caches</summary>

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

</details>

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

After native setup on macOS or Linux, check the services and available devices. The last command opens the microphone. Say a line after the cue and look for the transcript in your terminal.

```bash
~/.config/opencode/skills/talk/talk.sh status
~/.config/opencode/skills/talk/talk.sh devices
~/.config/opencode/skills/talk/talk.sh listen
```

Want the terminal to announce a passing build without listening for a reply?

```bash
TALK_AUTO_LISTEN=0 \
~/.config/opencode/skills/talk/talk.sh speak \
  'All tests passed. You may now blink.'
```

## Conversation protocol

On Unix, let the agent listen once to start the conversation. These examples assume `talk.sh` is on your PATH.

```bash
transcript="$(talk.sh listen)"
```

For each reply, `speak` handles the handoff back to the microphone.

```bash
transcript="$(talk.sh speak 'Assistant reply')"
```

With `TALK_AUTO_LISTEN=1`, `speak` synthesizes and plays the reply, emits the ready cue, records the next turn, transcribes it, and prints the next transcript to stdout. On Unix a spoken stop phrase returns `__TALK_STOP__`. Silence and failed captures are retried.

> [!TIP]
> One pair of ears is plenty. Calling `listen` immediately after `speak` opens a second recording cycle.

## Supported agents

| Agent | Installed skill path |
|---|---|
| Claude Code | `~/.claude/skills/talk/` |
| OpenCode CLI | `~/.config/opencode/skills/talk/` |
| OpenClaw | `~/.openclaw/skills/talk/` |
| Hermes Agent | `~/.hermes/skills/talk/` |
| Codex | `~/.codex/skills/talk/` |

After installing the skill for your agent, try asking **“Talk me through the last commit.”** The [Talk skill](skill/SKILL.md) describes the conversation loop and stop phrases.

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
These options change transcription only. Supertonic continues to use public ONNX TTS.

### Optional local Bark and Libra profile

On Apple Silicon, select Bark during interactive setup or use `./setup.sh --stt-backend=bark-mlx`. Leave off `--cpu` when requesting Apple GPU transcription. Speech synthesis remains on Supertonic CPU unless you choose another engine.

If a local Libra service is already running at `http://127.0.0.1:18892/v1/audio/speech`, try the following after setup.

```bash
STT_MODEL=bark-pro-mlx8 TTS_ENGINE=libra LIBRA_TTS_VOICE=nina \
  ~/.config/opencode/skills/talk/talk.sh speak "Hello, how can I help?"
```

The optional client requests a buffered WAV from the local service. It sends no provider credentials and stops if the service is unavailable. The installer does not install Libra or start its server.

## Optional xAI speech

Hosted xAI speech sends reply text to xAI. The Unix client checks the delivery instructions for each sentence before sending it.

<details>
<summary>How the sentence checks work</summary>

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

</details>

## Verified xAI and Google voices

<details>
<summary>Explore the optional voice catalogs and set up the companion bridge</summary>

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

</details>

## Runtime architecture

Three small jobs make a conversation. Silero spots the pause, Parakeet writes down your words, and Supertonic reads the answer. Your agent handles the thinking in the middle.

```text
   YOU                                      YOUR AGENT
    |                                           |
   mic --> Silero --> Parakeet --> text ------> |
    |                                           |
   ears <-- speakers <-- Supertonic <-- reply --+
    |
    +------ ready cue ------> your turn again
```

The diagram shows the default native loop. You can swap in [another speech engine](#tts-choices) or route playback through the [optional provider bridge](integrations/ai-sentence-tagger/README.md).

Detailed recorder coordinates, pre-warmed microphone behavior, barge-in, service boundaries, and platform differences are in [Architecture](docs/architecture.md).

## Configuration

Scripts read the environment of the launching process. They do not automatically source `.env.example`.

Here are the knobs you can turn.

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

Byte appreciates a green build. From the repository root, run the checks below.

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
- Barge-in listens for interruptions. Use headphones to keep speaker audio from triggering it.
- Windows and Unix orchestrators are separate implementations.
- Strict direct-xAI and companion-bridge enforcement is wired into Unix/macOS paths.
- Docker dashboard mode is cross-platform; direct container audio is Linux-only.
- Never commit API credentials or include them in prompts, logs, images, or issue reports.

## License

[MIT](LICENSE) covers the project code. Third-party models and dependencies retain their own licenses.

---

<p align="center">
  <code>[o_o] &gt; still here?</code><br>
  <a href="docs/troubleshooting.md">Fix a quiet mic</a> ·
  <a href="https://github.com/groxaxo/Local-VoiceMode-LLM/issues">Report a bug</a> ·
  <a href="#voice-studio">Back to the studio</a>
</p>
