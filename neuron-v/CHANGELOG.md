## 0.5.0 — Rebranding

- The product is renamed **Brain** (formerly Conec-Tor) and the virtual model **NEURON V** (formerly Gorilla V).
- The model is exposed as `neuron`, with `brain` as an alias.
- Environment variables with the `BRAIN_` prefix, `Brain.exe` binary, launchers and guide renamed.
# Changelog

## 0.4.2 — Closing pending items

- **Mandatory token outside loopback**: the engine does not start with an external
  `HOST` without `BRAIN_TOKEN`, and without a token it only accepts local connections.
- **TLS documented for LAN** (Caddy/nginx) in the README.
- **`fitToContext`** now measures only usable providers (with a key or keyless).
- **Daily quota** cuts at local midnight; `BRAIN_QUOTA_TZ_OFFSET` allows
  setting another offset.
- **Inactivity timeout** in streaming (`BRAIN_STREAM_IDLE_MS`, 60 s).
- **Launcher without a console** (`START.vbs`): opens the panel without a black window.
- **Configurable Claude model names** (`BRAIN_CLAUDE_SONNET/OPUS/HAIKU`).
- **Build and package for macOS/Linux**: `npm run build:unix` and `npm run package:unix`
  generate the binary and a `.tar.gz` with `INICIAR.sh`/`STOP.sh` on each system.
- **Signing scripts**: Authenticode (`sign:windows`), Developer ID + notarization
  (`notarize:macos`) and checksums/GPG signature (`sign:release`). The real signature requires
  your own certificates.
- **Double-click on `Brain.exe`**: opens the console and the panel in the browser.
- **Fixed panel titles**: Test and Status no longer show i18n keys.
## 0.4.1 — Claude and Codex working

- Claude Code uses its own settings: model `sonnet` with `modelOverrides` to `neuron`.
- Codex uses its own `CODEX_HOME` with `wire_api = "responses"` and model `neuron`.
- New **Generic (OpenAI-compatible)** snippet for Cursor, Cline, DeepSeek, Continue and SDKs.
- Both agents tested end to end: `/v1/messages` and `/v1/responses` → 200.

## 0.4.0 — Supervisor, logs and launchers

- **Supervisor** (`--supervise`): restarts the engine if it falls, with backoff and PID in
  `data/supervisor.pid`. INICIAR.bat and STOP.bat use it.
- **Structured logs** in `data/logs/app-YYYY-MM-DD.log`, with daily rotation,
  7-day retention and a record of each request (method, route, status, ms, model).
- **Claude Code and Codex launchers**: cards with a logo, installation detection,
  local version vs. latest from npm, a button that installs or updates and opens the agent
  pointing to Brain (`ANTHROPIC_*` / `OPENAI_*`, model `neuron`).
- **“Other agents” panel** next to it: endpoint, model, key and snippets for Cursor,
  DeepSeek, Cline and SDKs.
- New endpoints: `GET /api/agents`, `POST /api/agents/:id/install|launch`
  (loopback only + local header).

## 0.3.6 — Never a 413

- If the history exceeds the pool's window, NEURON V **trims the context**
  (keeps system + recent messages and shortens giant messages) and responds.
- Configurable cap with `BRAIN_PROMPT_BUDGET` (default 128k tokens).
- `x-brain-truncated: 1` header when there was trimming.
- The `context_too_large` error is avoided unless even the trimmed prompt does not fit.

## 0.3.5 — Flags and languages

- Language selector at the top right with SVG flags (Spain, United Kingdom, Brazil, China).
- Interface translated into Spanish, English, Portuguese and Chinese: navigation, titles, steps,
  keys, chat, status, notices and help texts.
- The chosen language is saved in the browser and kept on reload.
- Snippet titles are also translated (Claude Code, Codex, Ollama, curl, LAN).

## 0.3.4 — Simple console

- Interface reduced to 4 large screens: **Connect**, **Keys**, **Test** and **Status**.
- Connect is the initial and largest screen, with 3 numbered steps and copy buttons.
- The Catalog and System views are removed; the maintenance buttons move to Status.
- Keys shows only the loaded ones, with a toggle to see the empty ones.
- Simplified playground: no parameters panel, with the engine that responded under the message.
- Status: three numbers, engine list and maintenance, without charts or tables.

## 0.3.3 — Web console

- Dashboard rewritten as a product console: shell with side navigation and
  seven views (Overview, Playground, Providers, Catalog, Connect, Keys, System).
- Overview: model hero, KPIs, tokens/s chart on canvas, per-provider health
  and daily consumption.
- Real chat playground: token-by-token streaming, basic Markdown, parameters,
  stop, and a panel with engine/provider/latency/attempts.
- Searchable catalog with a filter by provider and tools; a "Test" button that opens the
  model in the playground.
- Keys and connection as their own views (before: modal and static block).
- System: limits, security, cache and maintenance with actions.
- Separate assets (`app.css`, `app.js`) also embedded in the `.exe`.

## 0.3.2 — Daily budget per provider

- Daily token accounting per provider (`data/quota.json`, with rollover).
- Rotation **before** exhausting the allowance: pressure in the score and exclusion at 100%.
- Learned cap: a daily quota 429 memorizes what has been consumed and avoids repeating it.
- `GET /api/metrics` includes consumption, budget and pressure per provider.
- Daily quota exhausted = 60 min cooldown (or until the reported reset).

## 0.3.1 — NEURON V identity

- The public model is renamed **NEURON V** (`neuron`), with the V for virtual
  visible in the API, the dashboard and the documentation.
- New aliases: `neuron-v`, `neuronv`, `gv` (client compatibility).
- Aligned product narrative: an open experiment with your own keys, without selling
  or reselling free tokens.
- `brain` is kept as a historical alias.

## 0.3.0 — Hardening and real packaging

### Security
- CORS with allowlist: only the dashboard itself and the declared origins receive
  CORS headers (before: `*` for any website).
- `Host` header validation (anti DNS-rebinding) with an explicit 403.
- The token is **no longer exposed** in `/api/connect`; it is queried with
  `POST /api/token/reveal` (loopback only + `x-brain-local: 1`).
- Token rotation: `npm run rotate-token` and `POST /api/token/rotate`.
- Warning at startup if the token is weak or is the example value.
- Atomic write of `.env` (tmp + rename).

### Correctness
- Real `502` when all providers fail (before: `200` with a made-up message
  that the agents took as a valid response).
- Response cache indexed by model **and** parameters (`temperature`,
  `max_tokens`, `stop`, `response_format`…). It no longer returns responses from another
  configuration.
- Unknown model → `404 model_not_found` (before it was silently substituted).
- Foreign families (`claude-*`, `gpt-*`, `gemini-*`…) are still mapped to
  `neuron` so as not to break agents, flagged with `x-brain-fallback: 1`.
- Fallback to another model when the request exists but is in cooldown.
- **Routing by context**: the prompt size is estimated and only models whose
  real window admits it are used; if none is enough, `413 context_too_large` (before
  it was sent to a 131k model and the upstream returned 400/502).
- Announced context of the virtual model: **1M** (clients like DSH/Claude Code ask for
  large windows; the window filter avoids the provider error).
- Consistent `max_tokens` in `/v1/completions` (300 s like the rest).

### Engine
- Score by measured health (model and provider success, warm pool latency,
  recent load) instead of fixed preferences by name.
- Providers with a low success rate automatically stop receiving traffic.
- Blocklist with a 6 h TTL and endpoints to unblock/clear.
- Fixed severity: a `402/412` no longer blocks the model forever, it only
  cools down the provider.
- Economical keep-alive: 6 models every 3 min (before 16 every 60 s) and a `200`
  counts as alive even if the text comes back empty.
- Streaming: empty reasoning chunks that broke clients
  and falsified the failover commit are discarded; TTFT of 10 s.
- "Free" detection in Gemini limited to its real free tier.

### Resilience and throughput
- Per-provider limits (RPM + concurrency) and a global in-flight cap: under
  saturation it rotates to the next provider instead of queueing.
- Emergency second pass that ignores cooldowns/blocklist (keeps NEURON
  emitting after a burst of 429s/errors).
- Guaranteed stream close: synthetic `finish_reason: stop` if the upstream does not
  send it (fixes "Stream ended without finish_reason" in agents).
- TTFT and candidate timeout scaled according to prompt size.
- `GET /api/metrics`: tokens/s, requests/s, in-flight and rejections per limit.
- Providers without a key no longer receive traffic (OpenRouter/Zen).
- Models with an insufficient window are discarded and, with large prompts,
  those with the most margin are prioritized.

### Packaging
- Reproducible build: esbuild → SEA blob → postject → automatic verification.
- The `.exe` actually starts (before it died with `TypeError: Invalid URL`).
- Dashboard and logos **embedded** in the binary; it works without the `src/` folder.
- Data folder with fallback to `%LOCALAPPDATA%` if the `.exe` path is not
  writable.

### Operation
- `npm run smoke`: 17 contract and security checks.
- `npm run typecheck` clean; `npm run build` verifies the binary.
- Dashboard: per-provider health, weak token warning and a button to view the token.
- `start_brain.bat` prefers the `.exe`; the installer compiles it if missing.
- README rewritten (architecture, endpoints, security, troubleshooting).

### Minor fixes
- Mojibake in error messages (`JSON invÃ¡lido` → `JSON inválido`).
- Dead code removed (`applyAmbition`, unused tier classification).
- Unified version in `0.3.0`.
