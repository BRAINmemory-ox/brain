#!/usr/bin/env bash
# Signs with Developer ID and notarizes the macOS binary.
# Must be run ON macOS, with Xcode Command Line Tools and build:unix already run.
#
# Required variables:
#   MACOS_SIGN_IDENTITY   "Developer ID Application: Name (TEAMID)"
#   APPLE_ID              Apple Developer account email
#   APPLE_TEAM_ID         10-character team ID
#   APPLE_APP_PASSWORD    app-specific password (appleid.apple.com)
#
# Usage: scripts/notarize-macos.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BIN="$ROOT/Brain"
if [ ! -f "$BIN" ]; then
  echo "Missing ./Brain. Build it first: npm run build:unix"
  exit 1
fi

for var in MACOS_SIGN_IDENTITY APPLE_ID APPLE_TEAM_ID APPLE_APP_PASSWORD; do
  if [ -z "${!var:-}" ]; then
    echo "Missing $var. Export it before notarizing."
    exit 1
  fi
done

echo "[1/4] Signing with Developer ID and hardened runtime"
codesign --force --options runtime --timestamp \
  --sign "$MACOS_SIGN_IDENTITY" "$BIN"
codesign --verify --strict --verbose=2 "$BIN"

echo "[2/4] Packaging for notarization"
ZIP="$(mktemp -d)/Brain.zip"
ditto -c -k --keepParent "$BIN" "$ZIP"

echo "[3/4] Submitting to notarytool (may take several minutes)"
xcrun notarytool submit "$ZIP" \
  --apple-id "$APPLE_ID" \
  --team-id "$APPLE_TEAM_ID" \
  --password "$APPLE_APP_PASSWORD" \
  --wait

echo "[4/4] Stapling the ticket"
xcrun stapler staple "$BIN"
spctl --assess --type execute --verbose=4 "$BIN"

echo ""
echo "Done: $BIN signed and notarized."
echo "After this you can regenerate the package: npm run package:unix"
