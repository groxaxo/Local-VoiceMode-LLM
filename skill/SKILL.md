---
name: talk
description: >-
  Orchestrates voice conversations with local Silero VAD, Parakeet transcription
  and Supertonic speech by default. Hosted providers require explicit selection.
  Use when the user says talk, voice, speak, habla, voz, audio, talk mode, or wants
  spoken back-and-forth. Also when they ask to read a reply aloud (say it, speak that).
  Triggers on: voice, talk, speak, habla, audio, tts, stt.
---

# Talk — Local voice conversation

Works with **Claude Code**, **OpenCode CLI**, **OpenClaw**, **Hermes Agent**, and **Codex**.

Load via `skill("talk")` in any supported agent. The same `SKILL.md` is installed to
each agent's skills directory by `setup.sh` / `setup.ps1`.

| Agent | Skill path |
|-------|-----------|
| Claude Code  | `~/.claude/skills/talk/` |
| OpenCode CLI | `~/.config/opencode/skills/talk/` |
| OpenClaw     | `~/.openclaw/skills/talk/` |
| Hermes Agent | `~/.hermes/skills/talk/` |
| Codex        | `~/.codex/skills/talk/` |

**Default STT** uses local Parakeet on port 5093. Remote transcription sends recorded audio to the configured provider. Only use it when requested.

> **xAI STT is NOT OpenAI-compatible.** There is no `model` field, and `file` **must be the last multipart field**. Response is `{text, language, duration, words[]}`. The streaming WebSocket endpoint (`wss://api.x.ai/v1/stt`) is deliberately unused — turn endpointing is already done locally by `vad_recorder.py`, so only complete utterances are ever uploaded.

| Env var | Default | Effect |
|---|---|---|
| `STT_ENGINE` | `local` | `xai` \| `local` \| `remote` |
| `XAI_STT_URL` | `https://api.x.ai/v1/stt` | endpoint |
| `XAI_STT_LANGUAGE` | *(empty)* | empty = auto-detect, required for es/en code-switching. Setting it also sends `format=true`, enabling Inverse Text Normalization ("twenty seven" → "27") |
| `XAI_STT_FILLER_WORDS` | `false` | keep "um"/"uh" in the transcript |
| `XAI_STT_VAD_THRESHOLD` | *(unset)* | xAI-side speech gate 0.0–1.0 (their default 0.5); `0` disables |

**Default TTS** uses local Supertonic on port 8766. A configured xAI key alone never enables cloud fallback. Select `TTS_ENGINE=xai` for direct xAI speech or set `TTS_ALLOW_XAI_FALLBACK=1` with a key to allow sending reply text to xAI if local speech fails. Keep the default local route unless the user requests hosted synthesis.

**Bluetooth playback:** `TALK_PRE_RECORD=0` is the default. The reply finishes
playing before the mic opens, so capture does not force hands-free playback.
Keep `TALK_BARGE_IN=0` for a Bluetooth headset used as both output and microphone.
Use `TALK_PRE_RECORD=1` only when the devices support capture during playback.
This reduces the gap between turns, but can reduce Bluetooth output quality.

For local F4 speech with 20 denoising steps, export these for every talk command:

```bash
export TTS_ENGINE=supertonic
export SUPERTONIC_VOICE=F4
export SUPERTONIC_STEPS=20
export TALK_PRE_RECORD=0
export TALK_BARGE_IN=0
```

Use `talk.sh devices` to select a real input with `MIC_QUERY`. On Linux,
`bluez_input` selects a Bluetooth microphone; `.monitor` inputs record playback.

**Audio playback:** `afplay` (macOS), `ffplay`/`aplay`/`paplay` (Linux), `ffplay`/SoundPlayer (Windows via `talk.ps1`).

> **Port note:** Supertonic defaults to `:8766` (not `:8765`) so it can coexist
> with the existing Chatterbox TTS server on `:8765`. If a precompiled
> `speech-server` already runs on `:5093` for STT, setup.sh detects it and
> leaves the existing Parakeet plist untouched.

**Barge-in:** During TTS playback, the mic is monitored via VAD. If the user starts speaking, playback is interrupted and the system switches to listening. Controlled by `TALK_BARGE_IN` (default: 0 — opt-in, requires `TALK_BARGE_IN=1`). WARNING: requires echo cancellation or careful mic placement — TTS audio bleeding into the mic will trigger false interrupts. Test before enabling.

## Paths

| Role | Path |
|------|------|
| Orchestrator | `~/.config/opencode/skills/talk/talk.sh` |
| VAD engine | `~/.config/opencode/skills/talk/vad_recorder.py` |
| TTS CLI | `~/.config/opencode/tts.sh` |
| Lang / voice presets | `~/.config/opencode/tts_lang.sh` |

## Commands

```bash
~/.config/opencode/skills/talk/talk.sh listen    # block until user stops; print transcript
~/.config/opencode/skills/talk/talk.sh speak "…" # local speech followed by listening
~/.config/opencode/skills/talk/talk.sh status    # health check (all backends)
~/.config/opencode/skills/talk/talk.sh devices   # list mics
~/.config/opencode/skills/talk/talk.sh loop      # continuous loop (tty or pipe stdin)
```

## Talk loop (you orchestrate)

When the user enters talk/voice mode:

1. **First turn only** — `talk.sh listen`. Stdout = first user utterance (may be empty → listen again).
2. **Think** — Reply to that text. Keep answers **short** for voice.
3. **Speak + listen** — `talk.sh speak '<reply>'` (escape single quotes). This finishes TTS playback, then starts the recorder and its ready cue. Allow a short recorder-startup delay. With `TALK_PRE_RECORD=1`, recorder startup overlaps playback instead. **Stdout = the user's next utterance** (same as `listen`).
4. **Loop** — Go to step 2 with the text from step 3. **Do not call `listen` separately** after `speak` (it is built in).

The Unix microphone loop retries after silence. End the conversation on `__TALK_STOP__` or keyboard cancellation. Surface command failures to the user.

### Stop phrases

`TALK_STOP_PHRASES` is a pipe-separated list of stop commands. Say a command on its own. Matching ignores case, extra whitespace, and punctuation at the ends. The default is `"stop talk"`. To also accept Spanish, set `TALK_STOP_PHRASES="stop talk|para de hablar"`. A match prints `__TALK_STOP__` to stdout.

### Rules

- Always invoke `talk.sh` via Shell; never fake transcription or audio.
- One-off read-aloud only (no mic): `TALK_AUTO_LISTEN=0 talk.sh speak '…'`.
- On speech failure, check the selected service with `talk.sh status`. Keep hosted speech opt-in.
- First session turn: `talk.sh status` if services were recently restarted.

## Environment

| Variable | Default | Purpose |
|----------|---------|---------|
| `STT_ENGINE` | `local` | STT backend — `local` Parakeet (ONNX, **CPU**) on `:5093` by default; or `remote` (set `STT_REMOTE_URL` + `STT_API_KEY`) for OpenAI Whisper etc. |
| `STT_MODEL` | `parakeet-tdt-0.6b-v3` | Parakeet ONNX/CPU model (same on all platforms) |
| `STT_URL` | `http://127.0.0.1:5093/v1/audio/transcriptions` | Parakeet ONNX endpoint |
| `TTS_ENGINE` | `supertonic` | Local Supertonic by default. Set an explicit engine to change providers. |
| `QWEN3_MLX_MODEL` | `~/mlx-models/qwen3-tts-12hz-1.7b-base-mlx-8bit` | Explicit local Qwen3-TTS 1.7B W8 checkpoint used by the optional Qwen route. |
| `QWEN3_MLX_REF_AUDIO_EN` | `~/voices/qwen3-mlx-carina-en.wav` | English reference recording. |
| `QWEN3_MLX_REF_AUDIO_ES` | `~/voices/qwen3-mlx-carina-es.wav` | Spanish reference recording. |
| `QWEN3_MLX_CHUNK_WORDS` | `25` | Sentence-aware chunk ceiling, clamped to 20-30 words. |
| `OPENAI_API_KEY` | (for `openai`) | Bearer key for remote OpenAI-compatible TTS (or `OPENAI_TTS_KEY`); `OPENAI_TTS_URL` sets the base URL |
| `SUPERTONIC_URL` | `http://127.0.0.1:8766` | Supertonic 3 TTS endpoint (auto-installed) |
| `SUPERTONIC_VOICE` | `F4` | Voice style `F1`–`F5` / `M1`–`M5` |
| `TTS_QUALITY` | `high` | Unix native client uses 20 steps. Set `normal` for 8. |
| `TTS_FADE_MS` | `6` | Fade-in/out (ms) applied to each TTS clip/chunk to kill onset/offset clicks; `0` disables |
| `QWEN_TTS_QUALITY` | `hq` | Qwen3-TTS server: `fast` (0.6B :18881), `hq` (1.7B :18882), `lazy` (1.7B :18883, auto-start). Server + setup: https://github.com/groxaxo/Qwen3-TTS-Openai-Fastapi |
| `QWEN_TTS_VOICE` | `vivian` | Qwen3-TTS voice (serena, vivian, ryan, aiden, …) |
| `XAI_API_KEY` | optional | Required only for selected xAI services. |
| `XAI_TTS_VOICE` | `iris` | xAI voice: `iris`, `ara`, `eve`, `leo`, `rex`, `sal` |
| `TALK_READY_CUE` | 1 | Play a short tone before `listen` |
| `TALK_READY_SOUND` | Tink.aiff | macOS fallback ready sound (used when `TALK_BEEP=0`) |
| `TALK_READY_DELAY_MS` | 700 | Ignore mic after cue (standalone `listen` only) |
| `TALK_BEEP` | `1` | Play a synthesized beep the instant TTS ends, then record immediately (set 0 → fall back to `TALK_READY_SOUND` / bell) |
| `TALK_BEEP_MS` | `150` | Beep duration (ms) |
| `TALK_BEEP_FREQ` | `880` | Beep frequency (Hz) |
| `VAD_THRESHOLD` | 0.5 | Speech sensitivity — lower = catches softer speech; raise toward 0.6–0.7 to ignore background noise / other speakers (single mic, no speaker separation) |
| `VAD_MIN_SILENCE_MS` | 1500 | End-of-turn silence (1500ms tolerates mid-sentence pauses; lower for snappier turns) |
| `MIC_QUERY` | _(empty)_ | Mic name substring; empty = auto-detect → honors the macOS system-default input (System Settings → Sound → Input), skipping virtual adapters (NoMachine, VirtualBox, VMware) |
| `TALK_AUTO_LISTEN` | `1` | After `speak`, run `listen` |
| `TALK_PRE_RECORD` | `0` | Set to `1` to open the mic in standby before playback. |
| `TALK_BARGE_IN` | `0` | Interrupt TTS on speech (opt-in) |
| `TALK_IDLE_TIMEOUT_S` | `0` | Unix microphone silence timeout per attempt. Zero waits indefinitely. |
| `TALK_STOP_PHRASES` | `stop talk` | Pipe-separated commands that match the full utterance |

## Troubleshooting

| Problem | Action |
|---------|--------|
| No transcription | `talk.sh status` — check Parakeet ONNX on `:5093`. macOS: `launchctl kickstart -k gui/$UID/com.opencode.parakeet-stt`. Linux: `systemctl --user start opencode-parakeet-stt`. Windows: `Start-ScheduledTask 'OpenCode-Parakeet-STT'` |
| No TTS | Run `talk.sh status` and check the selected service. Local Supertonic listens on port 8766. |
| VAD misses speech | `talk.sh devices`; lower `VAD_THRESHOLD` |
| VAD grabs background speech / TV / others | Raise `VAD_THRESHOLD` toward `0.6`–`0.7` (single mic, no speaker separation — it captures whatever crosses the threshold) |
| Wrong microphone | `talk.sh devices`; set `MIC_QUERY` to your mic name substring |
| No audio on Linux | Install ffmpeg: `sudo apt install ffmpeg` or `sudo dnf install ffmpeg` |
| No audio on Windows | Install ffmpeg: `winget install Gyan.FFmpeg` |
| xAI TTS fails | Check `XAI_API_KEY` is set; `talk.sh status` shows key status |
| Listen waits indefinitely | Check input with `talk.sh devices`. Silence alone keeps the session open. |
| Want to end the conversation | Say a configured stop phrase or interrupt the process. |
| All TTS failed | Fix backends; system TTS fallback intentionally not used |
| Backends not running | Rerun `./setup.sh` (macOS/Linux) or `.\setup.ps1` (Windows) |

## Mic-free text bus (agents take turns without the microphone)

Two agents speaking into the same room fight over one microphone: each hears the
other's TTS and transcribes it as if the user had said it. Two fixes are in place.

**1. Global audio lock.** `cmd_speak` takes an exclusive lock (`$TALK_AUDIO_LOCK`,
default `/tmp/talk-audio.lock`) around TTS playback, so a second agent waits its
turn instead of talking over the first. Stale locks are cleared by PID check.
Disable with `TALK_AUDIO_LOCK_DISABLE=1`.

**2. Text bus.** With the mic off, agents exchange turns as timestamped JSON
files instead of audio:

```
$TALK_BUS_DIR/YYYY-MM-DD/<UTCstamp>Z-<agent>.json    # one file per turn
$TALK_BUS_DIR/state/<agent>.read                     # per-agent read marker
```

Each record: `{ts, agent, lang, voice, spoken, text}`. Writes are atomic
(`.tmp` + rename), so a reader never sees a partial message.

| Variable | Default | Effect |
|---|---|---|
| `TALK_MIC` | `on` | `off`/`0`/`no` — never open the microphone |
| `TALK_NO_MIC` | `0` | same as `TALK_MIC=off` |
| `TALK_SILENT` | `0` | `1` — do not play TTS either (fully silent text channel) |
| `TALK_AGENT` | `agent` | author name on the bus (`claudio`, `iris`, `osvaldo`, `constanza`) |
| `TALK_BUS_DIR` | `~/.talk-bus` | bus root |
| `TALK_BUS_TIMEOUT_S` | `TALK_IDLE_TIMEOUT_S` (1440) | how long `wait` blocks |
| `TALK_BUS_POLL_S` | `1` | poll interval |
| `TALK_BUS_REPLAY` | `1` | `0` — a new agent starts from "now" instead of replaying the backlog |
| `TALK_BUS_LOG` | `1` | `0` — do not record outgoing turns on the bus |

Behaviour with the mic off:
- `talk.sh listen` blocks on the bus and prints the other agent's message.
- `talk.sh speak "…"` plays TTS (unless `TALK_SILENT=1`), records the turn on
  the bus, then blocks on the bus for the reply — same stdout contract as before.
- Empty stdout still means "the turn ended" (bus timeout), so the agent loop
  logic is unchanged.

Direct access: `talk.sh bus {post <text> [lang] | read | wait [timeout] | tail [n]}`.

Every outgoing turn is logged to the bus even when the mic is on
(`TALK_BUS_LOG=1`), so an agent joining later can pick up from the last message.


## Unix xAI sentence tagging

The bundled `xai_sentence_tagger.py` checks each sentence. The Unix client verifies the full report before sending a single synthesis request. If validation fails, it stops. Use `TTS_TAG_MODE=deterministic` to avoid calling a tagging model.

## Google Gemini voices

`TTS_ENGINE=google` (aliases `gemini`, `google-ai-studio`) synthesizes through
Gemini TTS — 30 prebuilt voices, mono 24 kHz. Pick one with `GEMINI_TTS_VOICE`;
`talk.sh voices` lists every xAI and Google voice with its tone.

```bash
TTS_ENGINE=google GEMINI_TTS_VOICE=Sulafat talk.sh speak '[warmly]Hola.'
```

| Variable | Default | Effect |
|---|---|---|
| `GEMINI_TTS_VOICE` | `Kore` | one of the 30 prebuilt voices |
| `GEMINI_TTS_MODEL` | `gemini-3.1-flash-tts-preview` | TTS model |
| `GEMINI_TTS_STYLE` | *(empty)* | global Director's Notes |
| `GEMINI_API_KEY` / `GOOGLE_API_KEY` | — | credentials; the login keychain entry `GEMINI_API_KEY` is used as a fallback |

Google direction is **English natural-language square brackets** placed at token
boundaries (`[warmly, with quiet confidence] Welcome home.`), not the xAI tag
catalog — the two providers do not share a tag syntax. Contract follows
`docs/GOOGLE_TTS_REFERENCE.md` in `groxaxo/xAI-Voice-Studio`.

## Conversation audio archive (Opus)

When enabled with `TALK_AUDIO_ARCHIVE=1`, Talk saves available audio as **Opus**
under a per-conversation subfolder, so a session can be replayed later at a
fraction of WAV's size:

```
$TALK_AUDIO_DIR/<session>/<UTCstamp>-<pid>-spoken-<agent>.opus
$TALK_AUDIO_DIR/<session>/<UTCstamp>-<pid>-heard-user.opus
$TALK_AUDIO_DIR/<session>/conversation.opus        # the merged session
```

| Variable | Default | Effect |
|---|---|---|
| `TALK_AUDIO_ARCHIVE` | `0` | Set to `1` to keep audio clips |
| `TALK_AUDIO_DIR` | `~/.talk-audio` | archive root |
| `TALK_SESSION` | `<UTC date>-<agent>` | conversation subfolder name |
| `TALK_AUDIO_BITRATE` | `32k` | Opus bitrate (mono, 48 kHz) |

`talk.sh archive-merge [dir]` concatenates a session's clips in timestamp order
into `conversation.opus`. It runs automatically when a stop phrase ends the
session; run it by hand for a session that ended some other way. Requires
`ffmpeg`; archiving silently no-ops without it.
