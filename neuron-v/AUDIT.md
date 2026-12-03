# General audit · Brain / NEURON V

- **Audited version:** 0.3.6
- **Date:** 2026-11-10
- **Artifacts:** source code (`src/`), `Brain.exe` (90.4 MB, SHA-256 `60DDAEFB…3243BF`), package `release/Brain-v0.3.6-win64.zip` (34.3 MB)
- **Scope:** functionality, security, privacy, legal, packaging, operation, quality, UX/i18n, performance and readiness for publication.
- **Method:** code inspection, running `tsc`, `npm audit`, smoke test, analysis of the binary and the package, review of logs and process status.

---

## 1. Executive verdict

**It is not ready for public release. It is ready for a controlled private beta.**

The product works and the engine is solid, but it lacks pieces that a public user demands and that a lawyer/antivirus demands too: license, third-party notices, code signing, privacy policy, incident log and a recovery mechanism when the process dies.

| Area | Score | Status |
|---|---:|---|
| Functionality / API | 8.5/10 | Ready |
| Engine and resilience | 8/10 | Ready (with caveats) |
| Local security | 7/10 | Acceptable |
| LAN security | 5/10 | Could be improved |
| Privacy | 8/10 | Good |
| **Legal / licenses** | **2/10** | **Blocking** |
| Packaging and distribution | 4/10 | Partial blocker |
| Operation and observability | 4.5/10 | Partial blocker |
| Quality and testing | 5.5/10 | Could be improved |
| UX / i18n / accessibility | 7.5/10 | Good, partial accessibility |
| Performance / scale | 7/10 | Sufficient for personal use |

**Overall readiness: 5.5/10.** Private beta: yes. Public: after closing the 6 blockers in section 6.

---

## 2. What was verified (evidence)

| Check | Result |
|---|---|
| TypeScript (`tsc --noEmit`) | **0 errors** |
| Contract smoke test | **18/18** (protocols, CORS, Host, token, 404, context trimming) |
| `npm audit` (prod and dev) | **0 vulnerabilities** |
| Authenticode signature of the `.exe` | **NotSigned** |
| Redistributable package | 7 files, no `.env`, no `data/`, empty template keys |
| Test in a clean folder without keys | Starts, dashboard 200, 35 free models, chat 200 via Kilo |
| Current service status | **stopped**: no process or listener on 8787 |
| Shutdown log | **does not exist** (the process ended without an orderly close) |
| Git repository | **there is none** |

---

## 3. Findings by severity

### P0 · Blockers for public

| # | Finding | Evidence | Impact |
|---|---|---|---|
| 1 | **No license of use.** There is no `LICENSE`, `EULA` or terms. | `Test-Path LICENSE` = False | Legally nobody can redistribute it or use it with clarity. |
| 2 | **No third-party notices.** The `.exe` is a modified copy of `node.exe` (Node.js 24.15) and redistributes V8/OpenSSL/ICU. | SEA binary; there is no `THIRD-PARTY-NOTICES` in the zip | It breaches the MIT/Apache/OpenSSL licenses when distributing. |
| 3 | **No privacy policy.** | There is no `PRIVACY.md` | Even if there is no telemetry, the user needs to know what is stored and what travels to the providers. |
| 4 | **Executable without a digital signature.** | `Status=NotSigned` | SmartScreen blocks it; antivirus may flag it; unprofessional image. |
| 5 | **No recovery after a crash.** `INICIAR.bat` launches the `.exe` directly, without a supervisor. | The process died and stayed down; there is no shutdown log | The user is left without service and without notice. |
| 6 | **No persistent incident log.** Only `stdout` to `brain.log`, without rotation or structured errors. | `brain_err.log` empty; log ends at the banner | Impossible to diagnose crashes or massive 429s in production. |

### P1 · Must be resolved before public

| # | Finding | Detail |
|---|---|---|
| 7 | **Single shared token, over plain HTTP.** For LAN, `Authorization: Bearer` is sent without TLS. | Recommended: TLS or reverse proxy; per-device tokens; revocation. |
| 8 | **A token is not required outside loopback.** With `HOST=0.0.0.0` and an empty token, the service is left open; there is only a warning in the console. | It should abort startup or force a token. |
| 9 | **No per-client limit.** The limits are per provider, not per local user/process. | A local script can exhaust allowances; for multiuser you need a per-key quota. |
| 10 | **Context window silently trimmed.** Since 0.3.6 the prompt is trimmed to 128k if it does not fit; the client only sees `x-brain-truncated`. | It may “forget” context with no visible explanation in the UI. |
| 11 | **`fitToContext` computes the maximum over unusable models.** It uses the whole free catalog, not only providers with a key. | It may choose a budget that no available engine can serve. |
| 12 | **No installer, uninstaller or updater.** Only a portable zip; updating means replacing by hand. | Friction and divergent versions. |
| 13 | **Windows x64 only.** The single binary does not run on ARM64 or macOS/Linux. | Limited market; the source code is cross-platform. |
| 14 | **Console visible on opening.** The `.exe` is a console subsystem; `INICIAR.bat` opens a black window. | Bad first impression. |

### P2 · Recommended improvements

| # | Finding | Detail |
|---|---|---|
| 15 | No linter/formatter or CI. | `tsc` clean, but no ESLint/Prettier or pipeline. |
| 16 | No unit tests. | Only end-to-end smoke; router, quota and trimming have no isolated tests. |
| 17 | No access logs or persisted request-id. | Hard to audit usage and errors. |
| 18 | No inactivity timeout in streaming. | A stream hung after the first token can last up to 300 s. |
| 19 | Daily quota reset in UTC. | In Venezuela the cut-off is at 20:00, not at local midnight. |
| 20 | Partial accessibility. | Missing `aria-pressed` on languages, `aria-live` in the chat and uniform visible focus. |
| 21 | No light mode. | Dark theme only. |
| 22 | Trademark risk “NEURON”. | A homonymous academic model exists; a trademark review is advisable. |
| 23 | No support channel or error reporting. | The user does not know where to send a log. |

---

## 4. Status by area

### 4.1 Functionality and API — 8.5/10
- Four protocols (OpenAI Chat/Responses, Anthropic, Ollama), SSE streaming, tool calling, virtual models and aliases.
- Tested: chat 200, tools, streaming, 404 on unknown, mapping of foreign families.
- **Risk:** the “1M of context” is for the pool, not a guarantee per model; the UI already clarifies this partially.

### 4.2 Engine and resilience — 8/10
- Rotation by measured health, cooldowns with TTL, emergency second pass, per-provider limits, daily budget with a learned cap, context trimming, guaranteed stream close.
- **Risk:** a single process, without a supervisor; if it dies, it does not come back.

### 4.3 Security — 6.5/10 (local 7, LAN 5)
Good: loopback by default, CORS with allowlist, `Host` validation (anti DNS-rebinding), token out of `/api/connect`, reveal only locally with a header, constant-time comparison, `.env` out of the package, keys never in logs or in the `.exe`.
Bad: weak token by default (`brain`), plain HTTP on LAN, no per-device revocation, no requirement of a token outside loopback, no per-client limit.

### 4.4 Privacy — 8/10
- Prompts and responses are not stored; only counters per model, quota and catalog.
- Keys only in the local `.env`.
- It is missing a formal declaration (policy) and an explanation of what is sent to each provider.

### 4.5 Legal — 2/10
- No own license, no EULA, no third-party notices, no privacy, no terms.
- Distribution of a modified Node.js without its license.
- Use of third-party free allowances: acceptable if each user brings their own key, but an explicit disclaimer is advisable and each provider's ToS should be reviewed for automated use.

### 4.6 Packaging — 4/10
- Reproducible and verified build; embedded assets; clean package tested without keys.
- Missing: signature, installer/uninstaller, updater, ARM64/cross-platform, hidden console, public hash and published changelog.

### 4.7 Operation — 4.5/10
- No watchdog, no autostart, no rotated logs, no metrics beyond `/api/metrics`, no alerts.
- The service died after ~1 h of use and nobody noticed.

### 4.8 Quality — 5.5/10
- 7,451 lines, 36 files, strict TypeScript without errors, 0 vulnerabilities, no `eval` or `child_process` at runtime.
- No linter, no unit tests, no CI, no git repo (there is no history or tags).

### 4.9 UX / i18n — 7.5/10
- 4 screens, 4 languages with parity of 80 keys, responsive, didactic texts, SVG flags.
- Partial accessibility and visible console on opening.

### 4.10 Performance — 7/10
- Per-provider limits, global cap, bounded cache, warm pool, context trimming.
- A single process and a single user; for a public service you need queues, per-client quotas and isolation.

---

## 5. What is good and should be preserved

1. **Zero runtime dependencies**: only Node builtins. Less attack surface and fewer licenses.
2. **Coherent local security**: CORS, Host, token, local reveal.
3. **Clean package**: verified without keys or data.
4. **Diagnostics**: `/api/status` and `/api/metrics` with health, quota, limits and warm pool.
5. **Error recovery**: failover, cooldowns, second pass, stream close.
6. **Documentation**: README, CHANGELOG, LEEME and `.env.example` complete.

---

## 6. Checklist to go public

### Blockers (without this, do not publish)
- [ ] Choose a license (proprietary with EULA or open) and add `LICENSE`.
- [ ] Add `THIRD-PARTY-NOTICES` with Node.js, V8, OpenSSL, ICU and other runtime components.
- [ ] `PRIVACY.md`: what is stored, what is sent, no telemetry.
- [ ] `TERMS.md` + disclaimer about free allowances and provider ToS.
- [ ] Sign the `.exe` (Authenticode) or publish hash + SmartScreen instructions.
- [ ] Supervisor that restarts the service and logs crashes to a rotated file.
- [ ] Require a token if `HOST` is not loopback (or abort startup).

### Necessary for a decent beta
- [ ] Hidden console on start (launcher without a black window).
- [ ] Installer with uninstaller and shortcut.
- [ ] Logs with rotation and `request-id`.
- [ ] Unit tests for router/quota/trimming + CI.
- [ ] Inactivity timeout in streaming.
- [ ] Fix `fitToContext` to use only usable providers.
- [ ] Support channel and report template.

### Desirable
- [ ] Cross-platform (ARM64, macOS, Linux).
- [ ] Per-device tokens and per-client quotas.
- [ ] Updater and version verification.
- [ ] Light theme and full accessibility.
- [ ] Opt-in telemetry (never by default).

---

## 7. Recommendation

1. **Now:** private beta with 5–10 trusted people, delivery by zip, explicit SmartScreen notice and direct support.
2. **In 1–2 weeks:** close blockers 1–6 (license, notices, privacy, signature, supervisor, logs) and publish as an “open beta”.
3. **Only after that:** call it “ready for public”, with installer, support and updates.

**Estimated effort for blockers:** 2–4 days of technical work, plus the time/cost of the signing certificate (Authenticode, typically 1–5 days and an annual cost).

---

## 8. Annex · Technical inventory

- Source: 36 files, 7,451 lines (TS/CSS/HTML/JS).
- Endpoints: `/v1/chat/completions`, `/v1/completions`, `/v1/responses`, `/v1/messages`, `/api/chat`, `/api/tags`, `/api/status`, `/api/metrics`, `/api/usage`, `/api/keys`, `/api/token/*`, `/api/blocklist/*`, `/api/cache/clear`.
- Default limits: 60 rpm and 3 concurrent per provider; 24 in flight; keep-alive 180 s; cache 10 min; prompt budget 128k.
- Data: `data/catalog.json`, `usage.json`, `quota.json`, `blocklist.json`; `.env` with keys.
- Package: `Brain-v0.3.6-win64.zip` · 7 files · 34.3 MB · unsigned.
