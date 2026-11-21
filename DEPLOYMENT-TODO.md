# Deployment to-do list

Tick each box in order. None of this needs touching code: it is a couple of commands, the
service variables and three links.

---

## A. Token (launch day)

- [ ] Launch `$BRAIN` on Pons and **copy the token address**.
- [ ] Check that the treasury is `0x0b0670906A8C4703F168d4c17D4249DF466810B8`.
- [ ] `node set-token.js 0x<TOKEN>` in `C:\Users\nonam\Desktop\Bots\pons-memory`.
- [ ] `scp data\deployed.json root@179.66.157.67:/opt/apps/pons-memory/data/`.
- [ ] `ssh … "chown brain:brain …/data/deployed.json && systemctl restart pons-memory"`.
- [ ] `curl -s https://noxsecurity.tech/memory/config` → `"ready":true`, `"token":"0x…"`.
- [ ] **Real decimals**: `"decimals"` in `/config` is a number (18 or the real one) and **not `null`**.
      If it comes out `null`, set `BRAIN_DECIMALS` or check the RPC: with `null` no payment adds up.
- [ ] **Token tax**: check in the real receipt how much reaches the treasury. If it is less than
      100, set `BRAIN_MIN_RATIO` (e.g. `0.97`) or deploy the token without tax. Without this every
      payment is rejected.
- [ ] The page already shows **"Connect an agent · 100 $BRAIN"** (reload without cache).

## B. Payment test (mandatory, before publishing)

- [ ] Test wallet with ≥100 $BRAIN.
- [ ] `Connect wallet` → sign (free, no charge).
- [ ] **Connect an agent · 100 $BRAIN** → sign the transfer.
- [ ] `/unlock` returns `key` (200).
- [ ] Config pasted into Cursor → `remember` + `recall` work.
- [ ] The 100 $BRAIN show up in the treasury.
- [ ] `/unlock` returns `"expires": null` → the key **does not expire** (one-time payment).
- [ ] Reusing the same key the next day still works (the agent stays inside).
- [ ] Call without a key → `-32003 payment required` (the wall is really closed).
- [ ] **Claim**: pay, close the tab before receiving the key, open it again → the key
      appears on its own (`"rotated": true`), the previous one stops working and you are not charged twice.

## C. Social links (X and GitHub only)

- [ ] Create the X account.
- [ ] Create the GitHub repo (public; it can be empty or only have the README).
- [ ] Open `app.js`, fill in at the top:

```js
const SOCIAL = {
  x: 'https://x.com/<usuario>',
  github: 'https://github.com/<usuario>/<repo>'
};
```

- [ ] Upload `app.js` to the server and reload: both buttons, in the header and in the footer, turn on.
- [ ] Nothing else on social: no Discord, no Telegram, no Medium. Only X and GitHub.

## D. Domain (if it ends up not being `noxsecurity.tech`)

- [ ] Point the new DNS at the server (`179.66.157.67`).
- [ ] `certbot --nginx -d <domain>` for the certificate.
- [ ] In `/etc/nginx/sites-available/noxsec`: change `server_name` and leave the rest the same
      (the private `location` and the rest at `410` are not touched).
- [ ] `nginx -t && systemctl reload nginx`.
- [ ] In `/etc/pons-memory.env`: `PONS_BASE=https://<domain>/memory` and `systemctl restart pons-memory`.
- [ ] In `page.html`: `og:image` and `og:url` **are already absolute** (`og:image` →
      `https://noxsecurity.tech/memory/og.png`, `og:url` → the slug). If the domain changes you have to
      change both, or the previews point to the old domain.
- [ ] Regenerate the private link only if you want to: the current slug is already secret
      (`/<console-slug>/`).
- [ ] Test: `/` → 410, `/memory/` → 404, `/<slug>/` → 200, `/memory/mcp` → 200.

## E. Service variables (`/etc/pons-memory.env`)

| Variable | Purpose | Required |
|---|---|---|
| `PORT` | local port (8741) | no |
| `HOST` | listen interface (`127.0.0.1`) | no |
| `PONS_BASE` | public URL the server announces in `/auth` | yes |
| `PONS_SECRET` | HMAC signing of the sessions; without it it does not start | **yes** |
| `PONS_SLUG` | value of the `X-Brain-Slug` header that serves the page | **yes** |
| `BRAIN_TOKEN` | $BRAIN token (alternative to `deployed.json`) | no |
| `BRAIN_TREASURY` | destination of the payments | yes |
| `BRAIN_PRICE` | $BRAIN per connection (100) | no |
| `RH_RPC` | chain RPC | no |
| `BRAIN_DECIMALS` | token decimals, if set by hand | optional |
| `BRAIN_MIN_RATIO` | minimum price ratio (tokens with tax) | optional |

`PONS_SLUG` and nginx go together: on the slug, nginx injects the `X-Brain-Slug` header and the server
serves `page.html` only if the value matches. If you change the value you have to change it in
**`/etc/pons-memory.env` and in `noxsec.conf`**, and reload nginx. Otherwise, `/memory/app` and the slug
return 404.

## F. Final verification (5 minutes)

- [ ] `/health` → `{"ok":true, …, "usage":{"connections":N}}`.
- [ ] `/config` → `pay_asset:"BRAIN"`, `price_per_connection:100`, `token` not null, `decimals` numeric.
- [ ] `/mcp` with `tools/list` → 4 tools.
- [ ] `/mcp` with `tools/call` without a key → `-32003`.
- [ ] `/mcp` with an invalid `Authorization` → `401` + `www-authenticate: Bearer realm="brain"`.
- [ ] The code is not served: `/memory/server.js` → 404 and `/memory/app` → 404.
- [ ] Your key `a892…5740` still works in DSH.
- [ ] The page shows orbs and beams rising into the brain (mobile and desktop).
- [ ] `robots.txt`, `llms.txt`, `ai.txt` respond and do not list the slug.
- [ ] `systemctl status pons-memory` → `active (running)`, user `brain`.
- [ ] Keys out of Brain's log:
      `grep -Ec 'Bearer|[?&](key|api_key)=' /var/log/nginx/brain-access.log` → **0**. The
      `brain_noargs` format does not save the query string; the general `access.log` is not the one audited.

## G. First hours after publishing

- [ ] Post 1 + thread from [BRAIN-MARKETING.md](BRAIN-MARKETING.md).
- [ ] Reply to **every** comment in the first hour.
- [ ] Watch `/health` every 30 min: `connections` and `requests` must rise.
- [ ] Check that there is no `unhandledRejection` in `journalctl -u pons-memory`.

---

### What NOT to do

- There is no need to deploy contracts: Pons provides the token and there is no custody.
- There is no need to set custody or lock variables: they no longer exist in the code.
- There is no need to touch the design or the text of the page.
- There is no need to publish how it is built inside.
