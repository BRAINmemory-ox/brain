# Security audit — Brain (MCP + console)

Date: 26–27 Nov 2026 · Scope: `https://noxsecurity.tech/<console-slug>/`, `/memory/*`,
the `pons-memory` service, nginx and data on disk.
Method: code review + active testing against the production server.

---

## Summary

**12 findings from the first pass** (2 critical, 4 high, 4 medium, 2 low), **6 from the
MCP verification** and **7 from the 27 Nov close-out**: all closed and verified in production.
Only one item remains open by product decision: OAuth 2.1 / DCR is not implemented, so
ChatGPT cannot connect.

---

## Findings and status

| ID | Sev | Finding | Evidence (before) | Status |
|---|---|---|---|---|
| **C1** | Critical | `/auth` issued a key with **any fake signature**: the wallet was not verified | `POST /auth {"signature":"aaaa…"}` → **200 + valid key** | ✅ Closed: the address is recovered with real EIP-191 and compared. Someone else's signature → **401** |
| **C2** | Critical | Node ran as **root** | `ps` → `root /usr/bin/node server.js` | ✅ Closed: `brain` user without a shell + `ProtectSystem=strict`, `ProtectHome`, empty `CapabilitiesBoundingSet=` |
| **C3** | High | `data/` at **644 root:root**: user memories in clear text, readable by any process on the VPS (another service was running) | `stat` → `644 root:root memories.jsonl` | ✅ Closed: `700` on the directory, `600` on files, owner `brain:brain` |
| **A1** | High | The API key travelled in the **query string** and was written to the access log | `grep "key=" access.log` → **8 lines** with keys | ✅ Closed: the key in the query **is ignored** (the request only authenticates with `Authorization: Bearer`) and it was being recorded in the log; now Brain's log **does not store the query string** and the old lines were purged |
| **A2** | High | **No rate limiting** on `/auth`, `/mcp`, `/api` | unlimited burst | ✅ Closed: 10/min auth and unlock, 60/min config, 120/min api, 240/min mcp per IP → **429** |
| **A3** | Medium | **No quota** of memory per wallet: a client could fill the disk | — | ✅ Closed: 2,000 characters per fact, 50,000 facts per wallet |
| **M1** | Medium | A large body **destroyed the connection** (502 without a clean response) | `POST /mcp` with 6 MB → **502** | ✅ Closed: 512 KB limit → **413** |
| **M2** | Medium | MCP without `Mcp-Session-Id` or **SSE** support: strict clients do not connect | JSON-only response | ✅ Closed: session header in `initialize` and `text/event-stream` when the client asks for it |
| **M6** | High | Keys issued before the audit with the broken scheme were still valid | `keys.json` with 4 keys | ✅ Revoked (`{}`), backup at `/root/keys-antes-auditoria.json` |
| **R1** | Medium | global nginx accepts **TLSv1 / TLSv1.1** | `ssl_protocols` in `nginx.conf` | ✅ Closed: `ssl_protocols TLSv1.2 TLSv1.3`; 1.0 and 1.1 rejected (verified with `openssl s_client`) |
| **R2** | Low | CSP with `unsafe-inline` (the page carried inline JS and CSS) | `content-security-policy` header | ✅ Closed: JS and CSS in external files; CSP `default-src 'self'` without `unsafe-inline` |
| **R3** | Low | Keys did not expire | — | ✅ By design: one-time payment, the key does not expire. It is revoked by deleting its entry in `keys.json` |

---

## Third round — surface, session and payment close-out (27 Nov)

| ID | Finding | Before | Now |
|---|---|---|---|
| **T1** | Server code was served over HTTP | `/memory/server.js` → **200** in clear text | **404**: exact allowlist (`app.js`, `orbs.js`, `app.css` and images) |
| **T2** | `/memory/app` reachable without going through the slug | **200** | **404** without the `X-Brain-Slug` header injected by nginx |
| **T3** | Connection sessions in RAM | a restart lost the session and with it the payment claim | token signed with HMAC (`PONS_SECRET`), 30 min, **survives a restart** |
| **T4** | A payment without a response left the payer without a key | money sent, nothing to claim | `tx_hash` in `localStorage`; on reload, `/unlock` returns `"rotated": true` and rotates the key |
| **T5** | Decimals assumed to be 18 | amount miscalculated with tokens of other decimals | read from `decimals()`; `BRAIN_DECIMALS` to pin them; `BRAIN_MIN_RATIO` for tokens with tax |
| **T6** | A fact's owner could come from `arguments` | a client could write on behalf of another wallet | it is **always** set by the authenticated wallet |
| **T7** | Query string in Brain's log | `?key=…` was being written | `brain_noargs` format (only `$uri`); old lines purged, 0 matches |

---

## Audit close-out in 4 phases (27 Nov)

1. **Code closed.** Static file allowlist: `server.js`, `discover.js`, `store.js`,
   `verify.js`, `usage.js` and `keccak.js` return 404; the 9 public ones still return 200.
2. **Page closed.** `/memory/app` requires `X-Brain-Slug`; without the header, 404. `/memory` is a 301 to
   `/memory/`, which is 404: the HTML only exists under the slug.
3. **Session and payment.** 30-min HMAC sessions that survive a restart, one transaction = one
   connection with key rotation, real token decimals and a non-forgeable owner.
4. **Clean log.** Brain's access log does not store the query string and the lines with keys were
   purged: `grep -Ec 'Bearer|[?&](key|api_key)='` on `brain-access.log` returns 0.

---

## What was already right

- **No SQL injection**: there is no database, only JSONL and memory.
- **No path traversal**: static files are served with a name and extension regex, without `/`.
- **XSS**: everything that is rendered is escaped; there is no `innerHTML` with unescaped data.
- **Secrets**: `PONS_SECRET` in `/etc/pons-memory.env` with `600 root:root`, outside the repo. The server **does not start** without it.
- **Headers**: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, CSP, HSTS.
- **nginx**: `server_tokens off` (it no longer reveals `nginx/1.24.0`).
- **Port**: 8741 listens only on `127.0.0.1`, behind nginx.
- **CORS**: `/mcp` answers preflight `204` with complete `access-control-*`; the rest of the server does not expose CORS.

---

## Second round — findings from the MCP verification

The verification agent found five more defects. All fixed and checked:

| ID | Finding | Before | Now |
|---|---|---|---|
| **S1** | **Rate limit bypass** by forging `X-Forwarded-For` (the first value was taken, which the client sets) | 14 requests with rotated XFF → **0 blocks** | uses `X-Real-IP`, which nginx sets → **400×10, then 429** |
| **S2** | An invalid key returned `200` + a JSON-RPC error: the client believed it was connected and failed on every tool | `200` | **401** + `WWW-Authenticate: Bearer realm="brain", error="invalid_token"` |
| **S3** | No CORS on `/mcp`: no browser client could connect | 0 headers | complete preflight with `access-control-*` and `expose-headers: mcp-session-id` |
| **S4** | Imprecise JSON-RPC codes | fake tool → `-32603`; batch → `-32601` | **`-32602`** and **`-32600`** |
| **S5** | `store.js` collapsed spaces with a badly escaped regex | stored `"  espacios   multiples  "` | **`"espacios multiples"`** verified in production |
| **S6** | Keys with no expiry | permanent | **Permanent on purpose** (one-time payment, the agent does not drop). The commercial model replaces expiry: you only pay again if the key is lost |

S1 check in production:

```
XFF rotado: 400 400 400 400 400 400 400 400 400 400 429 429 429 429
401 + www-authenticate: Bearer realm="brain", error="invalid_token"
tool inexistente -> {"code":-32602,"message":"unknown tool: nope"}
remember  "  espacios   multiples   de prueba  "  ->  "espacios multiples de prueba"
```

Pending by product decision (not a failure): ChatGPT cannot use the server because it does not
implement **OAuth 2.1 / DCR**. Adding it is a scope change, not a configuration change.

---

## How to verify it yourself

```bash
# 1. a fake signature must bounce
curl -sk -X POST https://noxsecurity.tech/memory/auth \
  -H 'content-type: application/json' \
  -d '{"signature":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","address":"0x000000000000000000000000000000000000dEaD"}' -w '\n%{http_code}\n'

# 2. no key, no data
curl -sk https://noxsecurity.tech/memory/api/memories -w '\n%{http_code}\n'

# 3. a large body answers cleanly
head -c 6000000 /dev/zero | curl -sk -X POST https://noxsecurity.tech/memory/mcp \
  -H 'content-type: application/json' --data-binary @- -w '\n%{http_code}\n'

# 4. the code is not served and the page requires the slug
B=https://noxsecurity.tech
for p in server.js discover.js app; do
  curl -sk -o /dev/null -w "%{http_code} /memory/$p\n" "$B/memory/$p"
done

# 5. the process is not root
ssh root@179.66.157.67 'ps -o user,cmd -C node | grep pons'

# 6. data permissions
ssh root@179.66.157.67 'stat -c "%a %U:%G %n" /opt/apps/pons-memory/data/*'

# 7. Brain's log does not store keys
ssh root@179.66.157.67 "grep -Ec 'Bearer|[?&](key|api_key)=' /var/log/nginx/brain-access.log"
```

Expected result: `400` · `401` · `413` · `404 404 404` · `brain` · `600 brain:brain` · `0`.

---

## Why "the bot wasn't catching on"

Two causes, both closed:

1. **The transport**: the server did not return `Mcp-Session-Id` or speak SSE. Clients that require it stayed at "connecting". Both things work now.
2. **Authentication**: when `/auth` was hardened (signature actually verified), any client holding an old key received `401`. The keys were revoked and you have to sign once again in the console.

Quick test that the endpoint is alive and speaks MCP:

```bash
curl -sk -X POST https://noxsecurity.tech/memory/mcp \
  -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{}}'
```

It must return `serverInfo: { name: "brain", version: "0.2.0" }`.
