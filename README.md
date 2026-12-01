# Brain · NEURON V

**Our first model: `neuron` — NEURON V.** The **V stands for virtual**: it is not a
trained model, it is a layer that orchestrates the free allowances of the main AI
houses as if they were a single one.

Local gateway that unifies the **free allowances** of several providers
(Cerebras, Groq, Google, Mistral, NVIDIA, OpenRouter, xAI, Kilo, OpenCode Zen,
DeepInfra, SambaNova, Fireworks and local Ollama) behind **a single virtual
model**: `neuron`.

A single port (`http://127.0.0.1:8787`) that speaks **OpenAI Chat Completions**,
**OpenAI Responses**, **Anthropic Messages** and **native Ollama**. With automatic
failover: if a provider fails, runs out or is slow, the engine jumps to the next
one without breaking the stream.

---

## What it is and what it is not

- **It is** an open experiment so that anyone can try NEURON V with **their own
  free keys**, on their machine, without paying anything.
- **It is** an orchestration layer: it distributes the load, rotates providers and
  keeps the conversation alive when a quota runs out.
- **It is not** a paid service or a resale of tokens. Brain **does not sell,
  does not resell and does not share** anyone's free allowances.
- **It does not** create accounts, does not bypass limits and does not multiply
  quotas: it uses what each provider officially gives you and respects its terms.

> **Honesty first:** the keys live only in your `.env`; they travel from your
> machine to each provider's official server. If an allowance runs out, NEURON V rotates.

---

## Status (v0.5.0)

| Area | Status |
|---|---|
| Chat / streaming / tools | ✅ tested end-to-end |
| OpenAI, Responses, Anthropic, Ollama protocols | ✅ tested |
| Failover with TTFT budget | ✅ |
| Local security (CORS, Host, token) | ✅ hardened; token mandatory outside loopback |
| Supervisor and logs with rotation | ✅ `--supervise` + `data/logs/` |
| Single `.exe` with embedded assets | ✅ reproducible and verified build |
| macOS / Linux | ✅ `build:unix` / `package:unix` scripts; the binary is compiled on each OS |
| Tests | ✅ contract smoke test (18 checks) |

---

## Requirements

- **Node.js 22.6+** (tested on 24.15). The installer manages it with `winget`.
- Windows 10/11, macOS or Linux.
- Internet connection for the providers.

---

## Web console

`http://127.0.0.1:8787` is four screens, in this order:

1. **Connect** (start): endpoint, snippet per agent and token, in three steps.
2. **Keys**: load the free allowances, with a link to each provider.
3. **Test**: chat with streaming and the actual engine that responded.
4. **Status**: tokens/s, connected engines and maintenance.

## Installation

```bat
INSTALL.bat
```

The installer verifies Node, creates `.env` from `.env.example`, installs
development dependencies and puts the `Brain` shortcut on the Desktop.

Start:

```bat
INICIAR_BRAIN.bat        :: launches the watchdog and opens the dashboard
npm start                   :: foreground (development)
Brain.exe               :: opens console and panel (without Node installed)
```

On macOS/Linux: `./install.sh` and `./start.sh`.

---

## Building the executable

```bash
npm install          # esbuild + postject
npm run build        # bundle → SEA blob → Brain.exe → verification
```

The build:

1. bundles `src/index.ts` into `dist/bundle.cjs` with esbuild;
2. generates the SEA blob **with the dashboard and logos embedded**;
3. injects the blob into a copy of `node.exe` with postject;
4. starts the `.exe` on a test port and confirms that it responds to `/api/ping`.

The result is a single `Brain.exe` (~92 MB) that serves the dashboard without the
need for the `src/` folder. If the `.exe` lives in a protected path, the data is
saved in `%LOCALAPPDATA%\Brain\data`.

---

## macOS and Linux

The code is portable, but the binary is generated **on each system** with the local Node:

```bash
npm install
npm run build:unix      # generates ./Brain and verifies it
npm run package:unix    # release/Brain-vX.Y.Z-macos-arm64.tar.gz | linux-x64...
```

- **macOS:** without `MACOS_SIGN_IDENTITY`, an ad-hoc signature is applied (only
  valid on the machine where it was compiled). To distribute: compile with
  `MACOS_SIGN_IDENTITY="Developer ID Application: …" npm run build:unix` and then
  `scripts/notarize-macos.sh`.
- **Linux:** the binary is left executable; integrity is published with SHA-256 and,
  optionally, a GPG signature (`GPG_KEY_ID=… scripts/sign-release.sh`).
- The `.tar.gz` package includes `INICIAR.sh` and `STOP.sh`.

## Code signing

Without a valid certificate **there is no possible signature**, and that block
cannot be resolved from the code:

| Platform | What is needed | Command |
|---|---|---|
| Windows | Authenticode certificate from a CA (.pfx or store) | `npm run sign:windows -- -PfxPath cert.pfx` |
| macOS | Apple Developer ID + notarization credentials | `scripts/notarize-macos.sh` |
| Linux | GPG key (optional; there is no universal PE signature) | `GPG_KEY_ID=… scripts/sign-release.sh` |

A self-signed certificate does **not** avoid SmartScreen; only one from a CA with
reputation (or Azure Trusted Signing) does. On macOS, without notarization Gatekeeper
keeps blocking the binary outside the machine that compiled it.

---

## Configuration (`.env`)

| Variable | Default | What for |
|---|---|---|
| `PORT` / `HOST` | `8787` / `127.0.0.1` | Port and bind |
| `BRAIN_TOKEN` | empty | Auth for non-loopback clients. **Rotate:** `npm run rotate-token` |
| `BRAIN_ALLOWED_ORIGINS` | empty | Extra CORS origins (comma). The dashboard itself always gets in |
| `BRAIN_ALLOWED_HOSTS` | empty | Extra valid hosts (anti DNS-rebinding) |
| `BRAIN_KEEPALIVE_MS` | `180000` | Cadence of the warm pool (`0` = off) |
| `BRAIN_KEEPALIVE_PROBES` | `6` | Models probed per cycle |
| `BRAIN_CACHE_TTL_MS` | `600000` | TTL of the identical-response cache (`0` = off) |
| `BRAIN_STREAM_IDLE_MS` | `60000` | Cut-off of a stream without new tokens (`0` = off) |
| `BRAIN_QUOTA_TZ_OFFSET` | empty | Offset in minutes for the daily quota cut-off (empty = local time) |
| `BRAIN_CLAUDE_SONNET` / `_OPUS` / `_HAIKU` | current names | Models that the Claude Code launcher maps to `neuron` |
| `BRAIN_LENIENT_MODELS` | `0` | `1` maps unknown models to neuron instead of 404 |
| `BRAIN_DATA_DIR` | `./data` | Catalog/usage/blocklist folder |
| `*_API_KEY` | empty | Keys for each provider |

The keys can be edited by hand **or** from the dashboard (`🔑 My API Keys`).
They are saved only in your local `.env`.

---

## Endpoints

| Method and route | Protocol |
|---|---|
| `POST /v1/chat/completions` | OpenAI Chat Completions (stream and non-stream) |
| `POST /v1/completions` | OpenAI legacy completions |
| `POST /v1/responses` | OpenAI Responses (Codex CLI) |
| `POST /v1/messages` | Anthropic Messages (Claude Code) |
| `GET /v1/models` | `neuron` and `brain` |
| `POST /api/chat`, `/api/generate`, `GET /api/tags` | Native Ollama |
| `GET /api/status`, `/api/usage`, `/api/models`, `/api/connect` | Panel and diagnostics |
| `POST /api/keys`, `DELETE /api/keys/:name` | Key management |
| `GET/POST /api/blocklist*`, `POST /api/cache/clear` | Operation |
| `POST /api/token/reveal`, `/api/token/rotate` | Token (loopback only + header `x-brain-local: 1`) |

Traceability headers in every inference response:
`x-brain-model`, `x-brain-provider`, `x-brain-virtual-model`,
`x-brain-cache`, `x-brain-attempts`, `x-brain-fallback`.

---

## Security

Threat model: your machine and your browser.

- **Loopback by default**: it listens on `127.0.0.1`. Local traffic does not ask for a token.
- **CORS with allowlist**: only the dashboard itself (and the origins you declare)
  receive CORS headers. Any random website **cannot** read your responses.
- **Anti DNS-rebinding**: the `Host` header is validated; a domain that resolves to
  127.0.0.1 does not pass.
- **The token is not exposed**: `/api/connect` returns `null`; seeing it requires
  `POST /api/token/reveal` from the machine itself with an explicit header.
- **Weak token detected**: startup warns if you are still using the example value.
- The provider keys are in `.env` in plain text (local use). If the
  machine is shared, protect the folder or use a dedicated user.

If you expose the port on the LAN (`HOST=0.0.0.0`), **define a strong token** and declare
the host/IP in `BRAIN_ALLOWED_HOSTS`.

---

## Architecture

```
Client (Codex / Claude Code / Cursor / SDK)
        │  OpenAI · Responses · Anthropic · Ollama
        ▼
  src/http/server.ts      router + CORS + Host + auth + statics
        │
        ├── http/openai.ts       chat/completions + models
        ├── http/responses.ts    Responses API
        ├── http/compat.ts       Anthropic + Ollama
        └── http/admin.ts        panel, keys, token, blocklist
        ▼
  core/router.ts          intent, health, candidate chain
        ├── core/execute.ts      no-stream + cache + sanitization
        └── core/stream.ts       SSE with zero-commit failover
        ▼
  providers/*.ts         13 adapters (catalog, headers, free/routable)
        ▼
  Official providers (user's free allowances)
```

### Routing

- **Intent**: alias (`neuron`, `auto`, `coder`…) → pool; catalog model →
  that model; foreign family (`claude-*`, `gpt-*`, `gemini-*`…) → neuron
  flagged as substituted; unknown → **404**.
- **Score**: real success of the model (Laplace) + success of the provider + warm pool
  latency + tools + context − recent load − failures. No hardcoded
  preferences: what works goes up, what fails goes down.
- **Failover**: non-stream 12 s per candidate; stream 10 s until the first *real*
  token, and it only switches candidate if no content has been sent yet.
- **Circuit breaker**: 429 → cooldown for quota; 5xx/401/403 → provider cooled
  down; 404 → model blocked for 6 h (with TTL, reversible from `/api/blocklist`).
- **Cache**: only responses identical in model **and** sampling parameters.

---

## Development

```bash
npm run typecheck     # tsc --noEmit
npm run smoke         # 18 contract/security checks (no network)
SMOKE_LIVE=1 npm run smoke   # + one real completion
npm run probe         # tests free models against the providers
npm run build         # packages and verifies the .exe
```

---

## Resilience under load

Designed for long sessions and heavy demand, not for a single request:

- **Per-provider limit**: `BRAIN_PROVIDER_RPM` (60/min) and
  `BRAIN_PROVIDER_CONCURRENCY` (3 simultaneous). If a provider is saturated,
  the router **rotates to the next one instead of queueing**: it never stays waiting.
- **Global cap**: `BRAIN_GLOBAL_INFLIGHT` (24) prevents a burst from opening
  hundreds of connections and destabilizing the process.
- **Emergency second pass**: if the whole chain fails, it retries with the
  best models ignoring cooldowns and blocklist (without ignoring keys or context).
- **Guaranteed end of stream**: if the provider closes without `finish_reason`, a
  `stop` close is synthesized; the agents (Codex, DSH, Claude Code) do not abort.
- **TTFT and timeouts scaled** to the prompt size: a 130k prompt has more
  budget than a 2k one.
- **Daily budget per provider**: `BRAIN_DAILY_TOKENS` (global) and
  `BRAIN_DAILY_BUDGETS` (JSON per house). When a provider answers "daily quota
  exhausted", what has been consumed is memorized as the real cap for the day and it rotates
  **before** hitting it again. Quota pressure lowers the provider in the ranking.
- **Telemetry**: `GET /api/metrics` returns tokens/s and requests/s (10 s and
  60 s windows), in-flight per provider, rejections per limit, daily consumption per
  provider and pool status.

## Common problems

| Symptom | Cause / solution |
|---|---|
| `EADDRINUSE` | Another process on the port. `PORT=8788` or close the other one |
| `401 unauthorized` from another machine | Missing `Authorization: Bearer <token>` |
| `403 host_not_allowed` | Access via undeclared IP/domain: add it to `BRAIN_ALLOWED_HOSTS` |
| `404 model_not_found` | The model does not exist: use `neuron` or query `/v1/models` |
| `502 all_models_failed` | All candidates failed or are in cooldown; check `/api/status` |
| Repeated responses | Active cache: `BRAIN_CACHE_TTL_MS=0` or `POST /api/cache/clear` |
| The `.exe` does not open | Recompile with `npm run build` (it verifies the startup itself) |

---

## Known limitations

- **Chat models** only; embeddings are not supported (explicit 501).
- The advertised context window is **1M**, but no free provider guarantees it:
  the engine filters candidates by each model's real window and, if the prompt does not fit
  in any of them, it responds `413 context_too_large` instead of failing against the upstream.
- The "free" catalog depends on what each provider publishes; the score corrects
  those that fail on the fly, but a provider can change its policy.
- No multiuser authentication or per-client quotas: it is a personal gateway.

---

## Notice

Brain is a personal tool that reuses **your** free keys.
It does not bypass limits or create accounts: if a provider exhausts your allowance, the engine changes
provider. Review the terms of each service before using it in production.

## Supervisor, logs and launchers (0.4.0)

- `Brain.exe --supervise` restarts the engine if it falls; `INICIAR.bat` uses it.
- JSON logs in `data/logs/app-YYYY-MM-DD.log` with daily rotation (7 days).
- In **Connect** there are **Claude Code** and **Codex** cards that detect whether they are
  installed, look for updates, install/update with npm and open the agent
  pointing to this Brain (`neuron`).
- Next to them is the text configuration for Cursor, DeepSeek, Cline or SDKs.

## Exposing on the LAN with TLS

The token travels in the `Authorization` header, so **do not expose the port
directly to the network**. Put a proxy with HTTPS in front and leave Brain on loopback:

```bash
# Caddy (obtains the certificate by itself)
caddy reverse-proxy --from https://brain.yourdomain.com --to 127.0.0.1:8787
```

```nginx
# nginx equivalent
server {
  listen 443 ssl;
  server_name brain.yourdomain.com;
  ssl_certificate     /etc/ssl/brain.crt;
  ssl_certificate_key /etc/ssl/brain.key;
  location / { proxy_pass http://127.0.0.1:8787; proxy_buffering off; }
}
```

In `.env`:

```ini
HOST=127.0.0.1
BRAIN_TOKEN=<strong token>
BRAIN_ALLOWED_HOSTS=brain.yourdomain.com
```

Since 0.5.0, if `HOST` is not loopback and there is no `BRAIN_TOKEN`, the engine **does not
start**. Also, without a token only local connections are accepted.
