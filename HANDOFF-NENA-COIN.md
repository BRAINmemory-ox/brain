# HANDOVER — Brain ($BRAIN) → Nena Coin agent

Continuity document. Read it all before touching anything. At the end are the pending
tasks in order, the exact commands and the traps that already cost us time.

Handover date: **28 Nov 2026**. Status: product finished and audited, **waiting for the token**.

---

## 1. What this is

**Brain** is an MCP server for permanent memory for AI agents. The agent stores atomic
facts (`remember`), retrieves them by relevance (`recall`), deletes (`forget`) and lists
(`memories_list`). A single server serves all clients: Cursor, VS Code, Codex, Claude,
Qwen, DeepSeek Harness or any MCP client.

- **Ticker:** `$BRAIN`
- **A single page, private, in English:** `https://noxsecurity.tech/<console-slug>/`
- **MCP endpoint:** `https://noxsecurity.tech/memory/mcp` (JSON-RPC 2.0 over HTTP,
  *streamable-http* transport)
- **Code:** `C:\Users\nonam\Desktop\Bots\pons-memory` (local) and `/opt/apps/pons-memory` (VPS)

## 2. Business model (do not change it without talking to the owner)

| Moment | What happens | How much |
|---|---|---|
| Connect wallet | EIP-191 signature, opens the agents panel | **free** |
| Connect an agent | pays, the server verifies the `Transfer` and issues the key | **100 $BRAIN, once** |
| Daily use | the agent remembers and queries with that key | **0** |
| Loses the key | requests another connection | **100 $BRAIN again** |

Rules the owner left in writing and that must be respected:

- **The key does not expire.** One-time payment. There is no subscription, no charge per use, no charge per hour.
- **There is no escrow, no deposit, no locked guarantee.** That system was removed from the code
  and from the documents; if you see it mentioned anywhere, it is a leftover and must be deleted.
- **No payment, no key.** `tools/call` without a valid key responds `-32003 payment required`.
- **The charge is triggered per agent connection**, not per wallet: 2 agents = 2 keys = 200 $BRAIN.
- **Tokens are never refunded.** The treasury belongs to the project: `0x0b0670906A8C4703F168d4c17D4249DF466810B8`.
- **Product privacy:** the code and the implementation are not published. The page lives at a
  secret slug and the rest of the domain responds `410`. Do not explain how it is built inside.
- **Public networks: only X and GitHub.** No Discord, Telegram or Medium.

## 3. Architecture (without dependencies, on purpose)

```
browser ──https──> nginx (noxsecurity.tech)
                       ├── /<console-slug>/  → 127.0.0.1:8741/app     (the page, X-Brain-Slug header)
                       ├── /memory/*       → 127.0.0.1:8741/*       (API + static files)
                       ├── /api/ /mcp /stats → 127.0.0.1:8545       (NULLVECTOR, another project: DO NOT touch)
                       └── everything else → 410
```

- Pure Node, **zero dependencies**. Port **8741** on `127.0.0.1` (changed from 8931 on 28 Nov
  because another connector needed that port; if you move it again, you have to touch
  `/etc/pons-memory.env` **and** `noxsec.conf`, and reload nginx).
- systemd service `pons-memory`, user `brain`, `ProtectSystem=strict`, `MemoryMax=512M`,
  `Restart=always`.
- Data in `/opt/apps/pons-memory/data/` (`700 brain:brain`, files `600`):
  `keys.json`, `paid.json`, `memories.jsonl`, `usage.json`, `deployed.json` (the last one does not exist yet).
- **The server `.js` files are NOT served over HTTP.** There is a whitelist of static files: `app.js`,
  `orbs.js`, `app.css` and images. If you add an asset, add it to the list in `server.js`.
- The page is only served if the request carries the `X-Brain-Slug` header that nginx injects on the
  slug. Without it, `/memory/app` returns `404`. The value is in `noxsec.conf` and in the environment's
  `PONS_SLUG`: **the two must match**.

### Files

| File | What for |
|---|---|
| `server.js` | The whole server: routes, auth, payment, MCP, static files (~532 lines) |
| `store.js` | JSONL store of facts, in-RAM index, lexical recall (simple TF-IDF) |
| `verify.js` | secp256k1 recovery of EIP-191 signatures, without dependencies |
| `keccak.js` | Own keccak-256 (Node only ships SHA3, which is no good) |
| `discover.js` | Detects the token: `BRAIN_TOKEN` or `data/deployed.json`; reads `decimals`, `chain_id`, validates `eth_getCode`; 60 s cache and deduplication |
| `usage.js` | Telemetry (requests, seconds, last signal). **It charges nothing** |
| `set-token.js` | Sets the token: validates on-chain, reads name/symbol/decimals, writes `data/deployed.json` |
| `app.js` · `page.html` · `app.css` · `orbs.js` | The single page and its effects (orbs + beams to the brain) |
| `deploy.sh` | Deployment with validation, backup, rollback and tests that fail red |
| `noxsec.conf` · `pons-memory.service` · `nginx-brain-log.conf` | Infrastructure as code |
| `_paytest.js` | **Payment test bench**: 54 checks, without a real token and without touching production |
| `AUDIT-4-PHASES.md` | Full audit done on 27 Nov, with what was fixed and what is pending |
| `DEPLOYMENT-TODO.md` · `CONTRACT-CHECKLIST.md` · `LAUNCH.md` | Launch-day checklists |
| `MCP-GUIDE.md` · `BRAIN-MARKETING.md` · `MASTER-PLAN.md` | Client installation guide, marketing, plan |
| `test.js` · `_*.js` | Loose development tests (not deployed) |

## 4. Real state today (verify, do not trust this text)

```bash
curl -s https://noxsecurity.tech/memory/config
# {"token":null,"treasury":"0x0b0670906a8c4703f168d4c17d4249df466810b8",
#  "ready":false,"source":null,"price_per_connection":100,"pay_asset":"BRAIN",
#  "chain_id":4663,"decimals":null}

curl -s https://noxsecurity.tech/memory/health
# {"ok":true,"memories":22,"uptime":...,"usage":{"wallets":1,...,"connections":1}}
```

- `token: null` → **charging is off because `$BRAIN` is not deployed yet**. It is the only
  thing missing for the button to go from *"Activate memory"* to *"Connect an agent · 100 $BRAIN"*.
- `chain_id: 4663` is the real one for Robinhood Chain, read from the RPC. The user's wallet has to
  be on that network; the page already checks it and offers to switch.
- There is **1 connection** (the owner's key) and 22 stored facts. That is normal, not a bug.
- The page renders with the effects, the wallet connected and the button off waiting for the token.

## 5. How work is done here (the commands that matter)

### Test the charge without a token and without touching production

```powershell
cd C:\Users\nonam\Desktop\Bots\pons-memory
node _paytest.js       # 54 checks · must print "0 fallidas"
```

It spins up a fake RPC, starts the real server in a temporary directory and tests: valid and
fake signature, malleable signature, correct payment, reuse of the same tx (rotation), payment from another wallet,
short amount, wrong destination, token decimals, non-forgeable `owner`, session that
survives a restart, `-32003` wall, fee-on-transfer tolerance. **If you touch the payment logic,
this has to stay green before deploying.**

### Deploy

```powershell
# 1. upload to a temporary directory on the VPS
scp server.js discover.js usage.js store.js verify.js keccak.js set-token.js `
    app.js app.css page.html orbs.js bg.webp og.png favicon.ico favicon.png `
    favicon-32.png icon-180.png pons-memory.service noxsec.conf nginx-brain-log.conf deploy.sh `
    root@179.66.157.67:/tmp/pm/

# 2. run the deployment (validates syntax, backs up, installs, tests)
ssh root@179.66.157.67 "SRC=/tmp/pm bash /tmp/pm/deploy.sh"
```

`deploy.sh` checks the syntax of all the `.js` files, tars the previous version, installs,
restarts, validates nginx **before** reloading, and runs 10 HTTP tests. If one fails, it exits with
code 1 and does not stay quiet. **It does not delete or rewrite `data/`** (only owner and permissions).

### Verify from outside

```powershell
$base = "https://noxsecurity.tech"
"/", "/memory/", "/<console-slug>/", "/memory/app", "/memory/server.js", "/memory/app.js" |
  ForEach-Object { "$_ → " + (Invoke-WebRequest "$base$_" -UseBasicParsing -SkipHttpErrorCheck).StatusCode }
# expected: 410 · 404 · 200 · 404 · 404 · 200
```

## 6. The day `$BRAIN` exists

1. Launch the token on Pons. Fees recipient: the treasury.
2. Set it in the app:

```powershell
node set-token.js 0x<YOUR_TOKEN>
scp data\deployed.json root@179.66.157.67:/opt/apps/pons-memory/data/
ssh root@179.66.157.67 "chown brain:brain /opt/apps/pons-memory/data/deployed.json && systemctl restart pons-memory"
```

3. Check that `/config` returns `"ready":true`, `"token":"0x…"` and **`"decimals"` numeric**
   (never `null`).
4. **Test the real amount that arrives at the treasury.** If the token charges a transfer fee
   (*fee-on-transfer*), the receipt will carry 97 instead of 100 and **all payments will be rejected**.
   Fix: `BRAIN_MIN_RATIO=0.97` in `/etc/pons-memory.env` and restart. It is tested in the test
   bench: with 0.97 a payment of 97 passes and one of 96 is rejected.
5. Pay 100 from a test wallet, close the tab **before** receiving the key and reopen
   it: the key must appear on its own, with `"rotated": true`, without charging twice.
6. Fill in the X and GitHub links in `const SOCIAL` (top of `app.js`) and deploy. The
   buttons are already in place and off.
7. Go through `DEPLOYMENT-TODO.md` completely and tick the boxes.

## 7. Traps that already cost us time (do not repeat them)

1. **Do not serve arbitrary `.js` files.** The most serious bug we had: `GET /memory/server.js` returned
   the entire backend. Static files go through a whitelist in `server.js`. If you add a public
   file, add it there and check that `/memory/server.js` still returns 404.
2. **`/memory/app` without the `X-Brain-Slug` header must return 404.** If you see the page at that URL, the
   header is not arriving and the slug's "privacy" is broken.
3. **Moving the port means two places, not one:** `/etc/pons-memory.env` and the two `proxy_pass` entries of
   `noxsec.conf`. It was validated with `nginx -t` before reloading and there are backups in `/root/noxsec.bak.*`.
4. **One transaction = one connection.** `data/paid.json` stores each `tx_hash`. If the same payer
   claims it, the key is **rotated**: the previous one is revoked and another is issued. Do not change this for a
   "free retry": it would open infinite keys with a single payment.
5. **Sessions are HMAC tokens signed with `PONS_SECRET`** and expire after 30 minutes.
   They survive a restart (before they were a `Map` in RAM and a restart left the payer unable to
   claim). Changing `PONS_SECRET` invalidates **sessions**, not keys: keys are pure `sha256`.
6. **The owner of a fact is always the authenticated wallet.** `arguments.owner` is ignored. If
   someone reverts that, it is possible to write into another wallet's memory.
7. **`data/` never leaves the server.** Not to the repo, not to the `.rar`, not to a chat. It holds hashes of
   keys and the user's memories. `.gitignore` already excludes it.
8. **A single link.** The page is not served at `/`, nor at `/memory/`, nor at `/brain/`. Do not create new
   "courtesy" routes: everything that is not the slug responds 410.
9. **There is no memories panel.** The panel only has a meter (connections, facts, requests, last
   signal) and a network table. Do not promise listing/deleting/exporting from the web: deleting is the `forget`
   tool.
10. **Be careful with marketing.** The figures on the page (`100×`, `<15 ms`, `192 B`) are the owner's and
    stay; what cannot be done is inventing new ones. And how it is built inside is not disclosed.

## 8. Where the secrets are (they are not copied here)

| Secret | Where it lives |
|---|---|
| `PONS_SECRET`, `PONS_SLUG` | `/etc/pons-memory.env` on the VPS (`600 root`) |
| Owner's API key (64 hex) | Owner's DSH config (`~/.dsh/cordis.patch.yml`) · 90 days no, **permanent** |
| Deployer key (gas only) | `C:\Users\nonam\.brain-treasury\deployer.txt` |
| Treasury | `0x0b0670906A8C4703F168d4c17D4249DF466810B8` (controlled by the owner) |

VPS access: `ssh root@179.66.157.67` (Ubuntu 24.04, nginx 1.24, node 20). There is no password
in this document and there must not be one in any.

## 9. What is pending, in order

- [ ] **Token `$BRAIN`** (blocks everything else). Then: `set-token.js` + `deployed.json` + restart.
- [ ] **Check decimals and fee-on-transfer** with a real payment before opening to the public.
- [ ] **X and GitHub** in `const SOCIAL` of `app.js`. Only those two.
- [ ] `og:image` and `og:url` are absolute: if the domain changes, they have to be changed.
- [ ] Copy of `data/` **outside** the VPS (today the backup is on the same disk) and test a real
      restore.
- [ ] `PasswordAuthentication no` in SSH (pending, requires the owner's confirmation).
- [ ] Go through `AUDIT-4-PHASES.md` §"What is left for the day of the token".

## 10. Rules for working with the owner

- Short, numeric answers, with artifacts that work. Do not explain to him what he already knows.
- Every change in production is verified **afterwards**, with the real output of the command.
- If something can break the service, it is validated beforehand (`nginx -t`, `node --check`) and a rollback is left in place.
- Do not ask what you can check yourself with a `curl`.
- The product is called **Brain**, the ticker **$BRAIN**. Never "QCompress".

---

### Quick start

```powershell
cd C:\Users\nonam\Desktop\Bots\pons-memory
node _paytest.js                                   # is the charge healthy?
curl -s https://noxsecurity.tech/memory/config     # is there a token?
```

If `_paytest` is green and `/config` has `token`, the product is selling. If not, the
pending item is the token. Everything else is done, audited and deployed.
