# 4-phase audit — Brain ($BRAIN)

27 Nov 2026. Four independent auditors in parallel, each with its own scope and read-only.
I verified every finding with my own tests before touching anything. What was fixed is
deployed and checked in production.

```
Phase 1  MCP server code
Phase 2  production, infrastructure and security
Phase 3  page and connection/payment flow
Phase 4  model, documentation and deployment
```

---

## Summary

| Phase | Findings | Critical | Fixed |
|---|---|---|---|
| 1 · Code | 14 | 2 | yes |
| 2 · Production | 14 | 1 | yes |
| 3 · Page | 34 | 1 | yes (the product ones) |
| 4 · Docs | 31 | 3 | yes |

Three defects were really serious and all three are closed and verified:

1. **The server code was served over HTTP.** `GET /memory/server.js` returned the 18,701
   bytes of the backend: payment logic, `sha256` of the keys and treasury. Anyone could read
   how the charge works.
2. **A single payment issued infinite keys.** `/unlock` did not remember the `tx_hash` used: you paid
   100 $BRAIN once and could mint as many keys as you wanted.
3. **`arguments.owner` overwrote the authenticated wallet.** Any client with a valid key
   could write facts into another wallet's memory, with `weight` 3, and poison what its
   agent reads on the next `recall`.

---

## Phase 1 — Server code

**What it found.** Payment replay (critical), privilege escalation via `owner` (critical), token
decimals assumed as 18, sessions in RAM without expiry, malleable signatures accepted, body
limit measured in characters and not in bytes, `initialize` returning the version the
client asked for, `/health` with a counter frozen at startup, `/config` without rate limit, and several
error messages that leaked internal details.

**What I verified.** I wrote a test bench (`_paytest.js`) that signs like a real wallet,
spins up a fake RPC with tailored ERC-20 receipts and starts the real server. Before fixing
anything, it reproduced the bug: *"reuse tx_hash → status 200 with a new key"*.

**What was fixed.**

- `data/paid.json`: one transaction = one connection. If the same payer claims the same
  `tx_hash`, the server **rotates** the key (revokes the previous one, issues a new one). There is still
  a single connection per payment, but whoever lost the response does not lose their money.
- `store.add({ ...args, owner: who })` and type validation: the owner can no longer be forged.
- `decimals()` is read from the token; the amount is calculated with the real decimals.
- Sessions: token signed with HMAC (`PONS_SECRET`), expires after 30 minutes and **survives a
  restart** (before, a restart left the payer without a session and with no way to claim).
- `verify.js`: only `v` 27/28, `s ≤ N/2`, strict 65-byte hex.
- Body limit by bytes + `content-length`; `initialize` always responds `2025-06-18`;
  `/health` really counts the facts; `/config` with rate limit; deduplication of the RPC
  query; internal errors to the log and a generic message to the client.

**Final test:** `node _paytest.js` → **54 checks, 0 failures**.

---

## Phase 2 — Production and infrastructure

**What it found.** The served code (critical), the page reachable at `/memory/app` without the
slug, agent keys written to `access.log` via `?key=`, `/memory/config` public, backup
on the same disk, no CAA, `client_max_body_size` of 10 MB versus 512 KB in the app, SSH with
password enabled and code leftovers in `/tmp`.

**What I verified.** I downloaded `server.js`, `discover.js`, `verify.js`, `keccak.js`,
`store.js`, `usage.js` and `set-token.js` over HTTP: all seven returned 200. The leak was confirmed.

**What was fixed.**

- Static whitelist: only `app.js`, `orbs.js`, `app.css` and images. The server `.js` files
  now return **404** (verified).
- The page is only served if the `X-Brain-Slug` header that nginx injects on the slug arrives;
  `/memory/app` bare returns **404**.
- Brain's own log (`brain_noargs`) that records `$uri` **without query string**, and the
  historical lines with keys were purged from `access.log` (they were test keys, not the current one).
- `client_max_body_size 1m`, `Permissions-Policy`, `MemoryMax=512M`, `StartLimitBurst=5`,
  clean `/tmp`, `PONS_MEMORY_OPEN` out of the environment.
- TLS 1.2/1.3, certificate valid until Feb 2027, UFW, fail2ban, `600 brain:brain` permissions:
  they were already fine and remain the same.

**Pending on your side (I do not touch it without your permission):** `PasswordAuthentication no` in SSH.

---

## Phase 3 — Page and payment flow

**What it found.** A payment could be lost: if the tab fell between the signature and `/unlock`, the
100 $BRAIN stayed in the treasury without a key (critical). The network was not checked, the key lived
only in `sessionStorage` (new tab = lost key), the UI did not detect a revoked key,
and there were copy contradictions: "1 ms" versus "<15 ms" and "one click in Claude" when Claude does not
have a one-click install.

**What I verified.** I loaded the page in production, with no console errors, with both
canvases active and the DOM ids correct (25 checked, 0 missing).

**What was fixed.**

- The payment is saved in `localStorage` **before** waiting for the receipt. On reload it is claimed on its own
  (`rotated: true`), without charging twice. If the button is pressed with a pending payment, it claims instead
  of paying again.
- The key moves to `localStorage`, it is validated on load (`401` → it is cleared and reactivation is offered) and
  it is warned that losing it costs another connection.
- Network check: `eth_chainId` against the real `chain_id` from the RPC (4663) and
  `wallet_switchEthereumChain` if it does not match.
- Consistent copy: "One click in Cursor or VS Code, copy-paste anywhere else", "<15 ms" in a single
  place. Contrast of the payment conditions raised to AA, `aria-live` on the notices, `<noscript>`,
  Cursor/VS Code buttons accessible by keyboard, `accountsChanged`/`chainChanged` wired up.
- `orbs.js`: when rotating the phone with "reduced motion" the background went blank; now it
  repaints the static frame. And the product's old name out of a public file.

---

## Phase 4 — Model, documentation and deployment

**What it found.** The step that turns on the charge in the checklist was badly written, the guide
taught diagnosing backwards (CORS, error codes, dead URLs), the marketing promised a
delete/export panel that does not exist and "one click in Claude", and the plan cited a deleted script.

**What I verified.** The treasury checksum that phase 4 considered invalid **is valid**:
I recalculated it with the `keccak` from the repo itself against five official vectors (5/5) and the correct form
is the one that was already in the code, `0x0b0670906A8C4703F168d4c17D4249DF466810B8`. It was not touched.

**What was fixed.** The 8 documents, with a final `grep` at zero for: old product URL,
`/brain/`, `/qcom/`, `QCompress`, escrow, `rate_per_hour`, 90 days, `deploy-hardening`, "1 ms",
`PONS_MEMORY_OPEN`, `-32001`, "one click in Claude". `deploy.sh` now validates syntax, backs up,
installs, restarts and **fails red** if a test does not match.

---

## Final state (verified in production, 27 Nov 19:14 UTC)

| Check | Result |
|---|---|
| `/` · `/memory/` · `/brain/` · `/usage/` · `/qcom/` | 410 · 404 · 410 · 410 · 410 |
| `/<console-slug>/` | 200 · `no-store`, `noindex`, CSP without `unsafe-inline` |
| `/memory/app` without header | **404** |
| `/memory/server.js` · `store.js` · `discover.js` · `verify.js` | **404** |
| `/memory/app.js` · `orbs.js` · `og.png` | 200 |
| `tools/list` with the owner's key | 200 (4 tools) |
| `tools/call` without a key | `-32003 payment required` |
| `/config` | `pay_asset BRAIN`, `price 100`, `chain_id 4663`, `decimals null` (still no token) |
| Repo vs server | 12/12 code files identical |
| Service | `active`, `User=brain`, `MemoryMax=512M`, 0 errors in 24 h |
| Brain log with keys | 0 matches |

---

## What is left for the day of the token

1. `node set-token.js 0x<TOKEN>` and upload `deployed.json` (the two exact commands are in
   [CONTRACT-CHECKLIST.md](CONTRACT-CHECKLIST.md)).
2. Check `decimals` in `/config` (never `null`) and **test the real amount** that arrives at the
   treasury: if the token charges fee-on-transfer, the receipt will carry 97 and
   `BRAIN_MIN_RATIO=0.97` has to be set (tested in the test bench: 97 passes, 96 does not).
3. Pay 100 from a test wallet, close the tab halfway and reopen it: the key must
   appear on its own and `rotated: true`.
4. Fill in `SOCIAL` in `app.js` with X and GitHub (the buttons are already in place).
5. Optional but recommended: a copy of `data/` outside the VPS and `PasswordAuthentication no`.
