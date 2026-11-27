# Complete audit — Brain ($BRAIN)

Date: 26–27 Nov 2026 · Scope: code, deployed server, page, config.
Result: **no blockers**. Cleanup done: custody gone, hourly billing gone,
ETH mode gone. Only **one charge remains: 100 $BRAIN per agent connection**.

---

## 1. Model (what it costs, no fine print)

1. **Connect a wallet** → free. It opens the agent panel. It charges nothing: `POST /auth` returns
   `{session, key:null, locked:true}`.
2. **Connect an agent** → **100 $BRAIN, once**, verified on-chain (`Transfer` ERC-20 →
   treasury, `from` = your wallet, amount ≥ 100 with the token's real decimals).
3. **No payment, no key** → no key, no deeplinks or config. Tested: `tools/call`
   without a key returns `-32003 payment required`.
4. There is no subscription, no usage billing, no locked deposit.
5. **One transaction = one connection.** If the same payer claims the same `tx_hash` again, the
   server ROTATES the key: it revokes the previous one and issues a new one. There is still one connection per
   payment and whoever lost the response does not lose their money.
6. The key **does not expire** (`exp: null`). You only pay again if it is lost: the server stores
   only its SHA-256 and there is no recovery.
7. The app detects the token on its own (`data/deployed.json` or `BRAIN_TOKEN`) in ≤60 s.

---

## 2. Deployed server (verified live)

| Control | Result |
|---|---|
| Process | `brain` (no root) ✅ |
| Unit hardening | `ProtectSystem=strict`, `ProtectHome=yes`, `NoNewPrivileges=yes`, `PrivateTmp=yes` ✅ |
| `/health` | 200 · real `usage.connections` ✅ |
| `/config` | 200 · `pay_asset:"BRAIN"`, `price_per_connection:100`, numeric `decimals` ✅ |
| `/auth` with a fake signature | 400 ✅ |
| `/auth` with a real signature | 200 · `key:null, locked:true` — it does not hand out a key without payment ✅ |
| Connection session | token signed with HMAC (`PONS_SECRET`), expires after 30 min and survives a restart ✅ |
| `/api/*` without a key | 401 ✅ |
| `/unlock` without a session | 401 ✅ |
| `/unlock` without a token | 400 `token not deployed yet` ✅ |
| `/unlock` with the same `tx_hash` | 200 · `"rotated": true`; the previous key is revoked ✅ |
| `/mcp` `tools/list` | 200 · 4 tools ✅ |
| `/mcp` `tools/call` without a key | 200 · `-32003 payment required` ✅ |
| `/mcp` with an invalid key | 401 + `WWW-Authenticate: Bearer realm="brain", error="invalid_token"` ✅ |
| `/mcp` with a valid key | 200 ✅ |
| CORS preflight (`OPTIONS /mcp`) | 204 with complete `access-control-*` ✅ |
| 700 KB body | 413 ✅ |
| Server code over HTTP | **404**: `/memory/server.js`, `/memory/discover.js`, `/memory/store.js` are not served (allowlist) ✅ |
| Page without the slug header | `/memory/app` without `X-Brain-Slug` → **404** ✅ |
| Owner of a fact | set by the authenticated wallet; `arguments` cannot override it ✅ |
| Token decimals | read from `decimals()`; 18 is never assumed without checking ✅ |
| TLS | only 1.2 and 1.3; 1.0 and 1.1 rejected ✅ |
| Headers | HSTS, CSP without `unsafe-inline`, `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` ✅ |
| nginx version | hidden ✅ |
| Keys in logs | Brain's own log (`brain-access.log`) without query string; 0 matches ✅ |
| Data | `600 brain:brain` (`keys.json`, `memories.jsonl`, `usage.json`) ✅ |
| Rate limit | by `X-Real-IP` (a forged XFF does not work) ✅ |
| Key expiry | **none**: one-time payment, the key does not expire (intentional) ✅ |

## 3. Public surface (a single page)

| Route | Response |
|---|---|
| `/` | 410 ✅ |
| `/memory` | 301 → `/memory/` ✅ |
| `/memory/` | 404 ✅ |
| `/memory/app` without `X-Brain-Slug` | 404 ✅ |
| `/memory/server.js`, `/memory/discover.js` | 404 ✅ |
| `/memory/app.css`, `app.js`, `orbs.js`, `bg.webp`, `og.png` | 200 ✅ |
| `/<console-slug>/` | 200 ✅ (private slug, `no-store`, `noindex`) |
| `/<console-slug>/index.html` | 404 ✅ |
| `/robots.txt`, `/llms.txt`, `/ai.txt` | 200, without listing the slug ✅ |

## 4. Page

- A single page, English text, Vice City black + lilac, brain in the background.
- **Effects restored**: energy spheres falling in a cascade and beams that rise and
  converge on the brain (`orbs.js`, two canvases, respects `prefers-reduced-motion`).
- Agent buttons: Cursor and VS Code deeplink; Codex, Claude, Qwen, DeepSeek and Other copy JSON.
  That is **7 clients**.
- Paywall: it only appears with a wallet connected and no key.
- Meter: connected agents, stored facts, requests, last signal. Network table: wallets,
  agents, requests, facts.
- There is no panel to list, delete or export memories: deletion is done with the
  `forget` tool from the agent.
- Social links: **only X and GitHub** (header and footer). They turn on when `SOCIAL` is filled in `app.js`.

## 5. Code

- No dependencies. No custody contracts, no `keeper`, no `contracts/`.
- `usage.js` is telemetry only (requests, seconds, last signal). There are no fees or
  settlements: the only charge is `/unlock`.
- `verify.js`: secp256k1 recovery with a self-check.
- `store.js`: quota of 50,000 facts per wallet, 2,000 characters per fact.
- All `*.js` files pass `node --check`; every `id` used by `app.js` exists in `page.html`.

## 6. Findings

| ID | Finding | Status |
|---|---|---|
| H1 | Temp files, logs and a dead `bg.mp4` in the repo | ✅ cleaned |
| H2 | Live data inside the project | ✅ `.gitignore`, outside the repo |
| H3 | An hourly billing model coexisted with per-connection billing | ✅ removed |
| H4 | A 50,000 custody coexisted with per-connection billing | ✅ removed from the code and the docs |
| H5 | The page lost its effects when consolidating to a single page | ✅ `orbs.js` is loaded again |
| H6 | X and GitHub buttons with no destination | ⏳ placed and turned off; they turn on when `SOCIAL` is filled in |
| H7 | Server `.js` files served in clear text (including `server.js`) | ✅ closed with an exact allowlist |
| H8 | `/memory/app` reachable without going through the slug | ✅ requires `X-Brain-Slug`; otherwise 404 |
| H9 | Sessions in RAM: a restart lost them | ✅ 30-min HMAC token that survives a restart |
| H10 | A payment without a response left the payer without a key or refund | ✅ claim with the same `tx_hash` and key rotation |
| H11 | Decimals assumed to be 18 | ✅ read from the token; `BRAIN_DECIMALS` to pin them |
| H12 | Query string in Brain's log | ✅ `brain_noargs` format + purge of the old lines |

## 7. Audit close-out in 4 phases (27 Nov)

1. **Code closed**: static allowlist — `server.js`, `discover.js`, `store.js` and the rest
   are no longer served over HTTP; the 9 public files still return 200.
2. **Page closed**: `/memory/app` requires the `X-Brain-Slug` header that nginx injects; without it,
   404. The HTML only lives under the slug.
3. **Session and payment**: 30-min HMAC sessions that survive a restart, one transaction = one
   connection with key rotation, real token decimals and a non-forgeable owner.
4. **Clean log**: Brain's access log does not store the query string and the old lines with keys
   were purged (0 matches).

The per-finding detail is in [SECURITY-AUDIT.md](SECURITY-AUDIT.md).

## 8. The only thing left to test live

The real payment: it requires the token to exist. On deployment day, first action: send 100
$BRAIN from a test wallet and confirm that `/unlock` returns the key, and repeat the
operation closing the tab to check the claim. It is a 30-second test, not a
development pending item. It is in [DEPLOYMENT-TODO.md](DEPLOYMENT-TODO.md).
