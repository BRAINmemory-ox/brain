# $BRAIN launch — exact sequence

One charge: **100 $BRAIN per agent connection**. Connecting a wallet is free and costs nothing.
There is no custody, no deposit, no locked bond, no subscription.

---

## Status (verified on the server, 26-27 Nov)

| Component | Status |
|---|---|
| MCP server in production | ✅ `pons-memory` active, user `brain`, no root |
| Private single page | ✅ `https://noxsecurity.tech/<console-slug>/` (200) |
| Rest of the domain | ✅ `410` at `/`; `/memory` → `301` and `/memory/` → `404` |
| Server code | ✅ not served: `/memory/server.js` → `404` (static allowlist) |
| Page without the slug header | ✅ `/memory/app` without `X-Brain-Slug` → `404` |
| Charge | ✅ $BRAIN only, 100 per connection; ETH mode removed |
| Custody / bond | ✅ **removed from the project** |
| Payment without a key | ✅ `tools/call` without a valid key → HTTP 200 + `-32003 payment required` |
| Payment without a response | ✅ the client stores the tx and claims it on reload; the server rotates the key |
| Connection session | ✅ HMAC token, 30 min, survives a service restart |
| Your key `a892…5740` | ✅ permanent (does not expire), tested in DSH |
| Page effects (orbs + beams into the brain) | ✅ restored and visible |
| X and GitHub buttons | ⏳ in place and turned off until the links exist |
| Treasury | `0x0b0670906A8C4703F168d4c17D4249DF466810B8` |

---

## Step 0 — Service variables

`/etc/pons-memory.env` (the service loads it with `EnvironmentFile=`):

| Variable | Purpose | Required |
|---|---|---|
| `PORT` | local service port (default 8741) | no |
| `HOST` | listen interface (default `127.0.0.1`) | no |
| `PONS_BASE` | public URL the server announces in `/auth` | yes, in production |
| `PONS_SECRET` | HMAC secret for the sessions; without it the service does not start | **yes** |
| `PONS_SLUG` | value the `X-Brain-Slug` header must carry for the page to be served | **yes** |
| `BRAIN_TOKEN` | $BRAIN token; alternative to `data/deployed.json` (the environment wins) | no |
| `BRAIN_TREASURY` | destination of the payments | yes |
| `BRAIN_PRICE` | $BRAIN per connection (100) | no |
| `RH_RPC` | chain RPC | no |
| `BRAIN_DECIMALS` | token decimals, if you want to set them by hand | optional |
| `BRAIN_MIN_RATIO` | minimum accepted price ratio (e.g. `0.97` if the token charges tax) | optional |

`PONS_SLUG` and nginx go hand in hand: `noxsec.conf` injects `X-Brain-Slug` in the slug's `location`
and the server serves `page.html` only if the value matches. If you change the slug, change it in **both
places** (`/etc/pons-memory.env` and `noxsec.conf`) or the page stops loading.

---

## Step 1 — Launch the token on Pons

ETH pair. Note down the token address. Fee recipient: the treasury above.

## Step 2 — Set the token in the app

```powershell
cd C:\Users\nonam\Desktop\Bots\pons-memory
node set-token.js 0x<TU_TOKEN>
```

It checks the on-chain code, reads name/symbol/decimals and writes `data/deployed.json`.

## Step 3 — Take it to the server

```powershell
scp data\deployed.json root@179.66.157.67:/opt/apps/pons-memory/data/
ssh root@179.66.157.67 "chown brain:brain /opt/apps/pons-memory/data/deployed.json && systemctl restart pons-memory"
```

## Step 4 — Verify

```bash
curl -s https://noxsecurity.tech/memory/config
# expected: "ready":true, "token":"0x…", "decimals":18 (or the real one, NEVER null),
#           "price_per_connection":100, "pay_asset":"BRAIN"

curl -s https://noxsecurity.tech/memory/health
# expected: "ok":true and usage.connections rising after the first payment
```

## Step 5 — Mandatory checks before opening the charge

1. **Token decimals.** `/memory/config` must return `"decimals"` with a number (18 or the
   real one) and **not `null`**. With `null` the amount is computed wrongly and every payment is
   rejected. If it comes out `null`, set `BRAIN_DECIMALS` in the environment or check the RPC.
2. **Fee-on-transfer (tax).** If the token charges tax, the treasury receives **less** than 100 and the
   payment is rejected with `payment below the connection price`. Check it in the real receipt
   (`paid` from `/unlock`): if ~97 arrives, set `BRAIN_MIN_RATIO=0.97` (the server accepts it between
   0.5 and 1) or deploy the token without tax. Without this step the charge is not opened.
3. **Real payment.** Test wallet with ≥100 $BRAIN → `Connect wallet` (free) →
   **Connect an agent · 100 $BRAIN** → `/unlock` responds 200 with `key` and `"expires": null` →
   `remember` + `recall` work in Cursor → the 100 $BRAIN are in the treasury.
4. **Claim (rotation).** Repeat the payment and **close the tab before receiving the key**. Open
   the page again: the key appears on its own, with `"rotated": true`, the previous one stops
   working and you are not charged twice. It is the proof that a payment without a response does not lose money.
5. **The code is not served.**
   ```bash
   curl -s -o /dev/null -w '%{http_code}\n' https://noxsecurity.tech/memory/server.js   # 404
   curl -s -o /dev/null -w '%{http_code}\n' https://noxsecurity.tech/memory/app          # 404
   curl -s -o /dev/null -w '%{http_code}\n' https://noxsecurity.tech/memory/app.js       # 200
   ```

## Step 6 — Publish

Post 1 + thread from [BRAIN-MARKETING.md](BRAIN-MARKETING.md). Single link:
`https://noxsecurity.tech/<console-slug>/`. Answer comments during the first hour.

---

## If something fails

| Symptom | Probable cause | What to check |
|---|---|---|
| `token not deployed yet` | `deployed.json` is missing or the token has no code | `cat data/deployed.json`, `node set-token.js 0x…` |
| `ready:false` | RPC down or wrong address | `RH_RPC`, the token's `eth_getCode` |
| `decimals:null` | the token does not expose `decimals()` | `BRAIN_DECIMALS`, RPC |
| `payment below the connection price` | you sent less than 100, or the token charges tax | `transfer` of 100e18; `BRAIN_MIN_RATIO` |
| `not a token transfer` | the tx did not go to the token contract | check `rec.to` |
| `no transfer to the treasury found` | you paid to another address | destination = treasury |
| `409 this payment belongs to another wallet` | the `tx_hash` was already claimed by another wallet | one transaction = one connection |
| `-32003 payment required` | call without a key | issue a key with `/unlock` |
| `401` with a key | key unknown on the server | sign in again on the slug |
| The page renders without effects | cache | reload; `orbs.js` is already served |
