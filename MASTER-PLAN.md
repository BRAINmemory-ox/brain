# MASTER PLAN — Brain ($BRAIN)

Status: **product deployed and working**. What remains is closing security, distributing and launching.
Plan owner: lead · Execution: WS1/WS2/WS3 agents + lead.

---

## PHASE 0 — Product (DONE)

| Deliverable | Status | Where |
|---|---|---|
| MCP server with `remember` / `recall` / `forget` / `memories_list` | ✅ production | `noxsecurity.tech/memory/mcp` |
| Per-wallet memory (EIP-191 signature genuinely verified) | ✅ | `verify.js` |
| Console with installation for 7 clients (Cursor, VS Code, Codex, Claude, Qwen, DeepSeek, Other) and config copy | ✅ | `https://noxsecurity.tech/<console-slug>/` |
| A single page: manifesto with brain, spheres and energy beams | ✅ | the same slug |
| Favicon and token logo generated from the brain | ✅ | `favicon.ico`, `og.png` |
| Complete copy in English | ✅ | landing + console |
| Marketing: 8 posts, thread, objections, checklist | ✅ | `BRAIN-MARKETING.md` |

---

## PHASE 1 — Security (IN PROGRESS, agents)

| ID | Task | Agent | Acceptance criterion |
|---|---|---|---|
| WS1-1 | Global TLS to `TLSv1.2 TLSv1.3` | ws1-infra | TLS1.1 handshake **fails**, TLS1.2 passes |
| WS1-2 | nginx log rotation + journald cap 500 M | ws1-infra | `logrotate -d` with no errors |
| WS1-3 | Daily backup of `data/` (14 copies, 700) | ws1-infra | valid tar in `/var/backups/brain` |
| WS2-1 | External CSS/JS in console and landing | ws2-frontend | HTML with no `<style>` or embedded JS |
| WS2-2 | CSP without `unsafe-inline` | ws2-frontend | header without `unsafe-inline` and a working page |
| WS3-1 | Complete MCP verification (4 tools, session, SSE) | ws3-mcp | evidence of each method |
| WS3-2 | Installation guide + diagnostics | ws3-mcp | `MCP-GUIDE.md` in English, verified against `server.js` (532 lines) |
| S1-S6 | 6 defects found by ws3 (rate limit, 401, CORS, status codes, regex, expiry) | lead | ✅ closed and verified |

Closed earlier: C1 (forgeable auth), C2 (root), C3 (permissions), A1 (key in URL and logs), A2 (rate limit), M1 (413), M6 (key revocation).

---

## PHASE 2 — Distribution (next, 1 day)

| Task | Depends on | Note |
|---|---|---|
| Own domain (`brain.xyz` / `getbrain.xyz`) | owner's decision | today it lives at `https://noxsecurity.tech/<console-slug>/` |
| Point the domain at the server and issue a certificate | domain | certbot, 10 min |
| Share metadata (`og:image`, `og:title`) | — | they are already absolute: `og:image` at `/memory/og.png`, `og:url` to the slug; if the domain changes they must be changed |
| Listing in MCP directories (Smithery, mcp.so, Glama) | WS3 guide | the listing is free traffic |
| Publish the guide at the slug | WS3 | today it is a repo file |

---

## PHASE 3 — Token launch (day 4)

1. **Pre-launch (T-24h)**: 5–10 real memories from your own agent in the console, so the meter doesn't show zero.
2. **T-2h**: installation test in a clean Cursor and in VS Code. If the button doesn't open the editor, it doesn't launch.
3. **Launch**: `$BRAIN` token on Pons, ETH pair, 3 % tax. Target curve 4.2 ETH.
4. **Publication**: post 1 + 8-tweet thread (see `BRAIN-MARKETING.md`), pinned tweet with the URL.
5. **First hour**: reply to every comment. It's half the reach.

**Curve success metric:** 100+ distinct wallets that **don't sell** within 24 h. Buys happen on their own; retention is the work.

---

## PHASE 4 — Post-launch (day 2 and 3)

| Day | Public deliverable |
|---|---|
| Day 2 | Post with real server numbers: memories stored, agents connected, 0 restarts |
| Day 3 | First "memory report": how many facts per wallet, how much space saved, one real anonymized case |
| Weekly | A new supported agent or a new feature; never a promise, always something already in production |

---

## OPEN RISKS

| Risk | Impact | Mitigation |
|---|---|---|
| Leaked `PONS_SECRET` key | high | rotation: change it in `/etc/pons-memory.env` and restart (invalidates in-flight sessions; already-issued keys are revoked separately by deleting their hash from `keys.json`) |
| VPS outage | high | WS1-3 daily backup + reinstall with `deploy.sh` (validates syntax, backs up, installs code and page, restarts and runs HTTP tests; does not touch `data/`) |
| Growth of `memories.jsonl` | medium | quota of 50,000 facts/wallet; migrate to SQLite if it exceeds 1 M lines |
| A single server | medium | KVM 1 is free and paid: backup node |
| "Quantum" complaints | low | the wink is in the copy; the numbers are verifiable |

---

## EXECUTION ORDER

```
[TODAY] WS1 + WS2 + WS3 in parallel  →  lead integrates and verifies
[D+1]   domain + metadata + listing in MCP directories
[D+2]   real content (5–10 memories from your own agent in the meter)
[D+3]   clean install rehearsal
[D+4]   token launch
[D+5..] daily report with real numbers
```
---

## TREASURY AND BILLING (fixed)

| Item | Value |
|---|---|
| **Treasury wallet** (`creatorFeeRecipient`) | `0x0b0670906A8C4703F168d4c17D4249DF466810B8` — valid EIP-55 checksum |
| **One-time charge** | 100 $BRAIN per agent connection, verified on-chain (`Transfer` → treasury) |
| **Connect wallet** | free, no charge |
| **Deposits / custody** | **do not exist** (removed from the code) |
| **Creator fee** | 3 % tax + 0.75 % of the curve fee (≈ 3.75 % of volume) |
| **Curve ETH** | liquidity locked in Uniswap v4, it is not free cash |

The wallet I generated (`0x5b89…aad8`) was discarded and its key deleted: 0 funds, it was never used.
