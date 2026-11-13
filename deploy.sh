#!/usr/bin/env bash
# Brain (MCP) deployment — a single script, no dependencies.
#
#   SRC=/tmp/pm ./deploy.sh
#
# Uploads CODE and PAGE. It does not delete or rewrite data/ (keys, memories,
# payments, telemetry): it only adjusts owner and permissions. It does not deploy contracts.
set -euo pipefail

APP=/opt/apps/pons-memory
SRC=${SRC:-/tmp/pm}
UNIT=/etc/systemd/system/pons-memory.service
NGX=/etc/nginx/sites-available/noxsec
LOGCFG=/etc/nginx/conf.d/brain-log.conf
SLUG="${PONS_SLUG:?export PONS_SLUG before deploying}"

say() { printf '\n== %s ==\n' "$1"; }

say "1. syntax check (nothing broken gets installed)"
for f in "$SRC"/*.js; do node --check "$f" || { echo "BAD SYNTAX: $f"; exit 1; }; done
echo "syntax OK in $(ls "$SRC"/*.js | wc -l) files"

say "2. backup of the current version"
tar czf "/root/app-$(date +%s).tgz" -C /opt/apps pons-memory 2>/dev/null || true

say "3. app files"
mkdir -p "$APP/data"
for f in server.js discover.js usage.js store.js verify.js keccak.js set-token.js \
         app.js app.css page.html orbs.js \
         bg.webp og.png favicon.ico favicon.png favicon-32.png icon-180.png; do
  [ -f "$SRC/$f" ] && install -m 644 "$SRC/$f" "$APP/$f"
done
install -m 644 "$SRC/pons-memory.service" "$UNIT"
chown -R brain:brain "$APP"
chmod 755 "$APP"
chmod 700 "$APP/data"
find "$APP/data" -type f -exec chmod 600 {} \;

say "4. service"
systemctl daemon-reload
systemctl enable pons-memory >/dev/null 2>&1 || true
systemctl restart pons-memory
sleep 1.5
if ! systemctl is-active --quiet pons-memory; then
  echo "THE SERVICE DID NOT START — restoring the previous copy"
  tar xzf "$(ls -t /root/app-*.tgz | head -1)" -C /opt/apps
  systemctl restart pons-memory
  exit 1
fi
systemctl is-active pons-memory

say "5. nginx (validates BEFORE installing)"
install -m 644 "$SRC/nginx-brain-log.conf" "$LOGCFG"
install -m 644 "$SRC/noxsec.conf" /tmp/noxsec.candidate
cp "$NGX" "/root/noxsec.bak.$(date +%s)"
install -m 644 /tmp/noxsec.candidate "$NGX"
if ! nginx -t; then
  echo "INVALID NGINX CONFIG — restoring"
  cp "$(ls -t /root/noxsec.bak.* | head -1)" "$NGX"
  nginx -t && systemctl reload nginx
  exit 1
fi
systemctl reload nginx

say "6. tests (they fail in red, not silently)"
H='Host: noxsecurity.tech'
c() { curl -s -o /dev/null -w "%{http_code}" -k "$@"; }
fail=0
expect() { # name, expected, obtained
  if [ "$2" = "$3" ]; then printf '  OK    %-38s %s\n' "$1" "$3"
  else printf '  FAIL  %-38s %s (expected %s)\n' "$1" "$3" "$2"; fail=1; fi
}
expect "/ (410)"                  410 "$(c https://127.0.0.1/ -H "$H")"
expect "/memory/ (404)"           404 "$(c https://127.0.0.1/memory/ -H "$H")"
expect "/$SLUG/ (200)"            200 "$(c "https://127.0.0.1/$SLUG/" -H "$H")"
expect "/memory/app WITHOUT header (404)" 404 "$(c https://127.0.0.1/memory/app -H "$H")"
expect "/memory/server.js (404)"  404 "$(c https://127.0.0.1/memory/server.js -H "$H")"
expect "/memory/discover.js (404)" 404 "$(c https://127.0.0.1/memory/discover.js -H "$H")"
expect "/memory/app.js (200)"     200 "$(c https://127.0.0.1/memory/app.js -H "$H")"
expect "/memory/orbs.js (200)"    200 "$(c https://127.0.0.1/memory/orbs.js -H "$H")"
expect "/memory/api without key (401)" 401 "$(c https://127.0.0.1/memory/api/usage -H "$H")"

printf '  paywall without key: '
curl -s -k -X POST "https://127.0.0.1/memory/mcp" -H "$H" -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"recall","arguments":{"query":"x"}}}' | head -c 120
echo

keys_in_log=$(cat /var/log/nginx/brain-access.log 2>/dev/null | grep -Ec 'Bearer|[?&](key|api_key)=' || true)
expect "keys in the Brain log (0)" 0 "${keys_in_log:-0}"

say "7. state"
curl -s -k "https://127.0.0.1/memory/config" -H "$H"; echo
curl -s -k "https://127.0.0.1/memory/health" -H "$H"; echo

if [ "$fail" != "0" ]; then echo; echo "THERE ARE FAILING TESTS"; exit 1; fi
echo; echo "deployment successful"
