# What changes when the token goes live

A single charge: **100 $BRAIN per agent connection**. There is no custody, no bond, no
usage charge and no subscription. That model **no longer exists** in the project: the custody
contracts and their scripts were removed (`contracts/`, `keeper.js`, the associated `deploy-*`).

Today the wall is closed because the token is not deployed: `/unlock` responds
`token not deployed yet`. As soon as it exists, it turns on without touching code.

---

## 1. Set the token (one command, that is all)

```powershell
cd C:\Users\nonam\Desktop\Bots\pons-memory
node set-token.js 0x<TU_TOKEN>
```

`set-token.js` checks that there is code on chain, reads `name`, `symbol` and `decimals`, and
writes `data/deployed.json`. **That file is the switch**: the app detects it in ≤60 s.

On the server, the two real commands are:

```powershell
scp data\deployed.json root@179.66.157.67:/opt/apps/pons-memory/data/
ssh root@179.66.157.67 "chown brain:brain /opt/apps/pons-memory/data/deployed.json && systemctl restart pons-memory"
```

```bash
curl -s https://noxsecurity.tech/memory/config
```

Expected: `"ready":true`, `"token":"0x…"`, `"decimals":18` (or the real one), `"pay_asset":"BRAIN"`,
`"price_per_connection":100`.

## 2. Environment variables (`/etc/pons-memory.env`)

| Variable | Value | Purpose |
|---|---|---|
| `PORT` | `8741` | local service port |
| `HOST` | `127.0.0.1` | listens only on loopback, behind nginx |
| `PONS_BASE` | `https://<your-domain>/memory` | public URL the server announces in `/auth` |
| `PONS_SECRET` | the one that already exists | **HMAC signing of the sessions**; without it the service does not start. Do not change it except for rotation |
| `PONS_SLUG` | the `X-Brain-Slug` value set by `noxsec.conf` | value the `X-Brain-Slug` header must carry for the page to be served |
| `BRAIN_TOKEN` | `0x<token>` | alternative to `deployed.json` (the environment wins) |
| `BRAIN_TREASURY` | `0x0b0670906A8C4703F168d4c17D4249DF466810B8` | destination of the payments |
| `BRAIN_PRICE` | `100` | $BRAIN per connection |
| `RH_RPC` | chain RPC | chain where the token lives and the receipt is verified |
| `BRAIN_DECIMALS` | e.g. `18` | **optional**: sets the decimals without querying them from the token |
| `BRAIN_MIN_RATIO` | e.g. `0.97` | **optional**: minimum accepted price ratio, for tokens with fee-on-transfer |

`PONS_SLUG` and nginx go together: `noxsec.conf` injects `X-Brain-Slug` in the slug's `location` and
the server serves `page.html` only if the value matches. If you change one, change the other
(`/etc/pons-memory.env` **and** `noxsec.conf`) and reload nginx; otherwise the page stops loading.

The variables from the previous model (custody lock and enforcement) no longer exist in the code: if
they are set, they do nothing.

## 3. What turns on by itself

| Change | Automatic |
|---|---|
| Button goes from *"Activate memory"* to **"Connect an agent · 100 $BRAIN"** | ✅ when the token is detected |
| `/unlock` stops responding `token not deployed yet` | ✅ |
| Verification of the ERC-20 `Transfer` (token, from = your wallet, to = treasury, amount ≥ 100) | ✅ already written |
| `Bearer` key issued only after verified payment | ✅ |
| "agents connected" counter in the panel | ✅ counts issued keys |

## 4. Mandatory checks before opening the charge

1. **Real decimals.** `GET /memory/config` must return `"decimals"` with a number (18 or the
   real one) and **not `null`**. With `null` the amount is computed wrongly and every payment is rejected.
2. **Fee-on-transfer (tax).** If the token charges tax, the treasury receives **less** than 100 and the
   server responds `payment below the connection price`. You have to see it in the real receipt (the
   `paid` returned by `/unlock`) and, if it applies, set `BRAIN_MIN_RATIO` (for example `0.97`) or
   deploy the token without tax. Without this, every payment is rejected.
3. **Real payment.** With a test wallet that has ≥100 $BRAIN: `Connect wallet` → sign (free,
   no charge) → **Connect an agent · 100 $BRAIN** → sign the transfer → `/unlock` responds 200
   with `key` and `"expires": null` → the config pasted into Cursor does `remember` and `recall` → the 100
   $BRAIN are in the treasury.
4. **Claim (rotation).** Pay, **close the tab before receiving the key**, open it again:
   the key appears on its own, with `"rotated": true`, the previous one stops working and you are not charged twice.
5. **The code is not served.**
   ```bash
   curl -s -o /dev/null -w '%{http_code}\n' https://noxsecurity.tech/memory/server.js   # 404
   curl -s -o /dev/null -w '%{http_code}\n' https://noxsecurity.tech/memory/app          # 404
   ```

If step 3 fails, the message says exactly what does not add up: `not a token transfer`,
`payment below the connection price`, `no transfer to the treasury found`, `transaction failed`.

## 5. After the first real payment

- Check `/memory/health`: `usage.wallets` and `usage.connections` rise.
- Check that `data/keys.json` has the new key with the correct `paid_wei` and `exp: null`.
- Nothing to reconcile with contracts: there is no deposit to return.

## 6. None of this changes

- The single page (`https://noxsecurity.tech/<console-slug>/`) and its design.
- The MCP at `/memory/mcp` and the `remember` / `recall` / `forget` / `memories_list` tools.
- The page texts: they already say "security fee per connection".

---

### One-line summary

You deploy the token on Pons → `node set-token.js 0x…` → `scp` of `deployed.json` and restart →
the server detects it → the button turns on with **100 $BRAIN** → you pay and the key is issued. There is
nothing else to turn on.
