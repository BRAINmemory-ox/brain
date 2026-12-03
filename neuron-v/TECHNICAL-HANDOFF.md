# Technical handover · Brain / NEURON V 0.4.2

Document for the distributor. **The paperwork and the licenses are outside this
handover**: here is the code, the real features, the project status, how it is
compiled and what is technically missing.

---

## 1. What the distributor receives

| Artifact | Path | What for |
|---|---|---|
| Ready binary | `release/Brain-v0.4.2-win64.zip` | Installation on Windows x64, without Node |
| Source code | `release/Brain-v0.4.2-source.zip` | Compile, audit and maintain |
| Manifest | `release/MANIFEST.txt` | Versions, SHA-256 and content |
| Audit | `AUDIT.md` | Findings, severities and checklist |

No artifact includes `.env`, keys, `data/`, logs or `node_modules`.

---

## 2. General status

| Area | Status | Comment |
|---|---|---|
| Rotation engine | ✅ Solid | Real failover, cooldowns, quotas |
| API (4 protocols) | ✅ Complete | OpenAI, Responses, Anthropic, Ollama |
| Dashboard | ✅ Complete | 4 views, 4 languages |
| Reproducible build | ✅ Verified | `npm run build` + automatic verification |
| Clean package | ✅ Verified | Tested in a new folder without keys |
| Tests | ⚠️ Partial | Smoke 18/18, no unit tests or CI |
| Operation | ✅ Covered | Supervisor with restart and rotated JSON logs |
| Distribution | ⚠️ Pending | No signature, installer or updater |
| Legal | ➖ Out of scope | The distributor assumes it |

**Operation:** the engine runs under `--supervise` (automatic restart with backoff) and
logs each request in `data/logs/app-YYYY-MM-DD.log` with daily rotation.

---

## 3. Features (real matrix)

### Protocols and endpoints

| Capability | Route | Status |
|---|---|---|
| OpenAI Chat Completions | `POST /v1/chat/completions` | ✅ streaming, tools, vision, `response_format` |
| OpenAI Completions (legacy) | `POST /v1/completions` | ✅ |
| OpenAI Responses | `POST /v1/responses` | ✅ text and input image |
| Anthropic Messages | `POST /v1/messages` | ✅ streaming and tools |
| Anthropic count_tokens | `POST /v1/messages/count_tokens` | ✅ estimated |
| Ollama chat | `POST /api/chat` | ✅ |
| Ollama generate | `POST /api/generate` | ✅ |
| Ollama tags / show / ps / version | `GET/POST /api/*` | ✅ |
| Model list | `GET /v1/models`, `/v1/models/count` | ✅ |
| Embeddings | `POST /v1/embeddings` | ❌ 501 (no free provider gives them) |
| Audio / transcription | — | ❌ not implemented |
| Image generation | — | ❌ not implemented |
| Rerank | — | ❌ not implemented |

### Virtual model

- **`neuron`** → NEURON V: 1,000,000 declared context, 8,192 output, tools.
- **`brain`** → alias of the same engine.
- Automatic aliases: `auto`, `free`, `best`, `default`, `fast`, `speed`, `instant`,
  `code`, `coding`, `coder`, `reason`, `reasoning`, `reasoner`, `deep`, `smart`,
  `neuron-v`, `neuronv`, `gv`, empty string.
- Foreign families (`claude-*`, `gpt-*`, `gemini-*`, etc.) are mapped to the pool
  instead of returning 404, so that stubborn agents work.

### Engine

- Scoring by measured health, cooldowns per error and per 429, emergency second
  pass, model blocklist with a 6 h TTL, warm pool.
- Limits: 60 rpm and 3 concurrent per provider, 24 global in flight.
- Daily quota per provider: configurable cap + cap learned from the 429.
- Exact cache (includes model and sampling parameters), TTL 10 min.
- Automatic context trimming when the prompt does not fit (128k budget).
- Streaming with a guaranteed first token and synthesized `finish_reason`.

### Panel

- 4 screens: Connect, Keys, Test, Status.
- 4 languages with parity of 80 keys: Spanish, English, Portuguese, Chinese.
- Live metrics, per-provider health, quota for the day, maintenance.

### Administration

`/api/status`, `/api/metrics`, `/api/usage`, `/api/models`, `/api/connect`,
`/api/keys` (POST/DELETE), `/api/token/reveal|rotate`, `/api/blocklist`,
`/api/cache/clear`, `/api/maintenance`, `/api/refresh`, `/api/test`.

---

## 4. Architecture

```
client (Claude Code, Codex, Cursor, SDK…)
        │  HTTP :8787
        ▼
src/http/server.ts        CORS · Host · token · statics · request-id
        │
        ├── openai.ts     /v1/chat, /v1/completions, /v1/models
        ├── responses.ts  /v1/responses
        ├── compat.ts     /v1/messages (Anthropic) · /api/* (Ollama)
        └── admin.ts      /api/*
                │
                ▼
src/core/execute.ts  +  stream.ts      cache · limits · metrics · quota
                │
                ▼
src/core/router.ts     health · cooldown · quota · context · candidates
                │
                ▼
src/providers/*.ts     13 adapters (mostly OpenAI-compatible)
```

Data in `data/`: `catalog.json` (aggregated catalog), `usage.json` (counters per
model), `quota.json` (daily consumption), `blocklist.json` (blocked models).
Configuration in `.env` next to the binary.

---

## 5. How it is compiled

Requirements: **Node.js 24.x**, Windows x64 for the binary, `npm install` once.

```bash
npm install          # esbuild, postject, typescript, @types/node
npm run typecheck    # 0 errors expected
npm run smoke        # 18/18 expected
npm run build        # generates Brain.exe
npm run package      # generates the clean zip in release/
```

`scripts/build.mjs` does: CJS bundle with esbuild → SEA blob →
`node --experimental-sea-config` → copies `node.exe` → injects with postject →
starts the binary on port 8899 and verifies that it responds.

On macOS/Linux the equivalent is `npm run build:unix` (`scripts/build-unix.mjs`):
the same flow with the local Node, ad-hoc `codesign` or Developer ID on macOS,
`chmod +x` on Linux and `npm run package:unix` for the `.tar.gz` with
`INICIAR.sh`/`STOP.sh`.

Observed time: ~20–40 s of build, ~1 s of verification, `.exe` of 88.3 MiB.

---

## 6. Quality evidence (last run)

| Test | Result |
|---|---|
| `tsc --noEmit` | 0 errors |
| Contract smoke | 18/18 |
| `npm audit` (prod and dev) | 0 vulnerabilities |
| Package without keys | verified (empty template, no `.env` or `data/`) |
| Start in a clean folder | 200 on `/api/ping` and `/v1/models`; chat depends on the user's allowances |
| Binary signature | **unsigned** |
| Git repository | **does not exist** |
| Linter / CI | **do not exist** |

---

## 7. Limitations and known faults

| # | Topic | Impact | Workaround / suggested fix |
|---|---|---|---|
| 1 | ~~No supervisor: if the process dies, it does not come back~~ | — | ✅ Resolved in 0.4.0 with `--supervise` |
| 2 | ~~No access log or rotation~~ | — | ✅ Resolved in 0.4.0 (`data/logs/`) |
| 3 | Single token over plain HTTP for LAN | High | TLS/reverse proxy or tunnel; per-device tokens |
| 4 | ~~Does not require a token if `HOST` is not loopback~~ | — | ✅ Resolved in 0.4.2: the engine aborts on startup |
| 5 | ~~`fitToContext` measures over the whole catalog~~ | — | ✅ Resolved in 0.4.2: it filters by `providerReady` |
| 6 | ~~Quota reset in UTC~~ | — | ✅ Resolved in 0.4.2: local midnight + `BRAIN_QUOTA_TZ_OFFSET` |
| 7 | ~~Streaming without an inactivity timeout~~ | — | ✅ Resolved in 0.4.2: `BRAIN_STREAM_IDLE_MS` (60 s) |
| 8 | ~~Console window visible on opening~~ | — | ✅ Resolved in 0.4.2: `START.vbs` |
| 9 | ~~Windows x64 only~~ | — | ✅ `build:unix` / `package:unix` scripts for macOS and Linux; they must be run on each OS |
| 10 | No installer, uninstaller or updater | Medium | MSIX/Inno Setup + updater |
| 11 | Silent context trimming | Low | Visible warning in the dashboard |
| 12 | No per-client limit | Low | Quota per key/device |
| 13 | No unit tests or CI | Low | Vitest + GitHub Actions |
| 14 | Catalog depends on third parties and changes by itself | Low | It is expected: refresh every 10 min |
| 15 | Embeddings 501 | Informative | Document that there is only chat |

---

## 8. Runbook

### Start / stop

```bat
INICIAR.bat     :: creates .env if missing, starts and opens the browser
START.vbs     :: same, but without a console window
STOP.bat     :: kills the process listening on the port
```

### Environment variables (`.env`)

| Variable | Default | What for |
|---|---|---|
| `PORT` | `8787` | Port |
| `HOST` | `127.0.0.1` | Listening interface |
| `BRAIN_TOKEN` | empty | Bearer token (empty = loopback only) |
| `BRAIN_ALLOWED_ORIGINS` | empty | Extra CORS origins |
| `BRAIN_ALLOWED_HOSTS` | empty | Extra allowed hosts |
| `BRAIN_PROVIDER_RPM` | `60` | RPM per provider |
| `BRAIN_PROVIDER_CONCURRENCY` | `3` | Concurrent per provider |
| `BRAIN_GLOBAL_INFLIGHT` | `24` | Global in flight |
| `BRAIN_KEEPALIVE_MS` | `180000` | Keep-alive cadence (`0` turns it off) |
| `BRAIN_KEEPALIVE_PROBES` | `6` | Models per cycle |
| `BRAIN_CACHE_TTL_MS` | `600000` | Cache TTL |
| `BRAIN_REFRESH_MIN` | `10` | Catalog refresh |
| `BRAIN_PROMPT_BUDGET` | `128000` | Cap before trimming context |
| `BRAIN_DAILY_TOKENS` | `0` | Daily cap per provider (0 = free) |
| `BRAIN_DAILY_BUDGETS` | empty | Caps per provider in JSON: `{"groq":500000}` |
| `BRAIN_COOLDOWN_429` | `90` | **Seconds** of penalty per 429 |
| `BRAIN_COOLDOWN_ERROR` | `45` | **Seconds** per error |
| `BRAIN_STREAM_IDLE_MS` | `60000` | Stream cut-off without new tokens (0 = off) |
| `BRAIN_QUOTA_TZ_OFFSET` | empty | Minutes of offset for the daily cut-off (empty = local time) |
| `BRAIN_CLAUDE_SONNET` / `_OPUS` / `_HAIKU` | current names | Models of the Claude Code launcher that map to `neuron` |
| `BRAIN_LENIENT_MODELS` | `false` | Accept unknown models |
| `BRAIN_DATA_DIR` | `./data` | Data folder (fallback to `%LOCALAPPDATA%\\Brain\\data`) |
| `BRAIN_ROOT` | detected | Forced root |

### Quick operations

- **Add key:** panel → Keys → paste → Save. It is written to `.env`.
- **Rotate token:** `npm run rotate-token` or panel → Token → Generate a new one.
- **View health:** `GET /api/status`; **metrics:** `GET /api/metrics`.
- **Clear cache:** panel → Status → Empty cache.
- **Backup:** copy `.env` and `data/`. Restoring is copying back.

---

## 9. What the distributor must do (technical)

1. **Code signing** of the `.exe` (Authenticode) and publication of the SHA-256.
2. **Installer** with uninstaller and shortcut (or MSIX).
3. **Windows service** to start with the system (the supervisor already covers crashes).
4. **Updater** or release channel with integrity verification.
5. **Support:** channel, report template and log collection.
6. **Opt-in telemetry** (never by default) if usage is to be measured.
7. **Download hosting** with checksums and public changelog.
8. **Additional builds** ARM64/macOS/Linux: the `build:unix` and
   `package:unix` scripts already exist; they must be run on each target system.

## 10. What we need back

- Crash reports with `data/logs/app-YYYY-MM-DD.log` and time.
- Version and operating system.
- Cases where failover is not enough (all providers in 429).
- Perceived latency per agent.

---

## 11. Suggested technical roadmap

| Priority | Task | Status | Effort |
|---|---|---|---|
| 1 | Supervisor + rotated logs | ✅ 0.4.0 | — |
| 2 | Mandatory token outside loopback, stream timeout and local quota | ✅ 0.4.2 | — |
| 3 | TLS/reverse proxy documented for LAN | ✅ documented (Caddy/nginx) | — |
| 4 | Signing and installer | Pending | 1–2 days (+ certificate) |
| 5 | Unit tests for router/quota/trimming + CI | Pending | 1–2 days |
| 6 | Updater (the version manifest already exists) | Pending | 1 day |
| 7 | Accessibility and trimming notice in the UI | Pending | 0.5 day |
| 8 | Builds ARM64/macOS/Linux | Scripts ready; they still need to be run on each OS | 1–2 days |

---

## 12. Annex

**Providers (13):** Cerebras, Groq, Google Gemini, Mistral, NVIDIA NIM,
OpenRouter, Kilo, OpenCode Zen, DeepInfra, SambaNova, Fireworks, xAI, local Ollama.

**Catalog:** dynamic. Last measurement: 771 total models, 89 free
routable. It changes according to what the providers expose.

**Source:** 42 files, 8,967 lines (TS/CSS/HTML/JS) in `src/`, without runtime dependencies.

**Product contract that must not be broken:**

- The model id is `neuron` (visible name NEURON V).
- The declared context is 1,000,000.
- A 200 is never simulated: if everything fails, a structured 502.
- The keys belong to the user and live only in their `.env`.
- The panel does not show the token unless explicitly requested locally.

---

## 0.4.0 update · supervisor, logs and launchers

This section replaces whatever corresponds in the previous document.

### Supervisor

- `Brain.exe --supervise` (or `node src/index.ts --supervise`) launches the engine
  as a child process and restarts it if it falls.
- Backoff: 1 s, 2 s, 4 s… up to 30 s; it resets to 1 s if the child lasted more than 60 s.
- Supervisor PID in `data/supervisor.pid`; `STOP.bat` kills the whole tree.
- `INICIAR.bat` already starts in supervisor mode.
- Tested: killing the child → a new process listening in ~2 s; logs with
  `supervisor.exit` and `supervisor.restart`.

### Logs

- `data/logs/app-YYYY-MM-DD.log`, JSON Lines, daily rotation and 7-day retention.
- Events: `start`, `stop`, `request` (method, route, status, ms, IP, model,
  provider, trimmed), `supervisor.*`, `uncaught`, `unhandled-rejection`.
- `BRAIN_LOG_CONSOLE=1` duplicates to the console for debugging.

### Claude Code and Codex launchers

- Cards with a logo in step 2 of Connect.
- They detect installation (`where`), local version (`--version`) and latest published
  (`npm view`, cached 10 min).
- If missing: `npm install -g @anthropic-ai/claude-code` or `@openai/codex`.
- If there is a new version: it updates with the same command.
- It opens a terminal with the environment pointing to this Brain:
  - Claude: `ANTHROPIC_BASE_URL`, `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_MODEL=neuron`.
  - Codex: `OPENAI_BASE_URL=<base>/v1`, `OPENAI_API_KEY`, `codex -m neuron`.
- The generated `.cmd` lives in `data/launchers/` and contains the token in clear text
  (same as `.env`); it is not served over HTTP.
- It requires Node/npm on the machine to install or update.

### New endpoints

| Method | Route | Notes |
|---|---|---|
| GET | `/api/agents` | Status of Claude and Codex |
| POST | `/api/agents/:id/install` | Installs or updates; loopback only + `x-brain-local: 1` |
| POST | `/api/agents/:id/launch` | Opens a terminal with Brain; same guard |

### Resolved limitations

- **#1 no supervisor** → resolved.
- **#2 no rotated logs** → resolved.

## 0.4.2 update · pending items closed

- **Mandatory token outside loopback**: without `BRAIN_TOKEN`, the engine does not start
  with an external `HOST` and only accepts local connections.
- **TLS for LAN** documented in the README (Caddy and nginx).
- **`fitToContext`** measures only usable providers (with a key or keyless).
- **Daily quota** cuts at local midnight; `BRAIN_QUOTA_TZ_OFFSET` allows another offset.
- **Inactivity timeout** in streaming: `BRAIN_STREAM_IDLE_MS` (60 s).
- **Launcher without a console** (`START.vbs`).
- **Configurable Claude model names** (`BRAIN_CLAUDE_SONNET/OPUS/HAIKU`).

Still pending: signing, installer/updater, Windows service for automatic startup,
per-client limits, unit tests and CI, trimming notice in the UI and
non-Windows builds.
