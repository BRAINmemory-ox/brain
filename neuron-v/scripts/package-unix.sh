#!/usr/bin/env bash
# Packages the Brain binary for macOS or Linux.
# Must be run ON the target system, after: npm run build:unix
#
# Usage: npm run package:unix   (or ./scripts/package-unix.sh)
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

OS="$(uname -s)"
ARCH="$(uname -m)"
case "$OS" in
  Darwin) PLATFORM="macos" ;;
  Linux) PLATFORM="linux" ;;
  *) echo "Unsupported system: $OS (use macOS or Linux)"; exit 1 ;;
esac
case "$ARCH" in
  x86_64|amd64) ARCH="x64" ;;
  arm64|aarch64) ARCH="arm64" ;;
  *) echo "Unsupported architecture: $ARCH"; exit 1 ;;
esac

if [ ! -f "Brain" ]; then
  echo "Missing binary ./Brain. Build it first: npm run build:unix"
  exit 1
fi

VERSION="$(node -p "require('./package.json').version")"
NAME="Brain-v${VERSION}-${PLATFORM}-${ARCH}"
STAGE="release/${NAME}"
TARBALL="release/${NAME}.tar.gz"

echo "[1/4] Preparing ${STAGE}"
rm -rf "$STAGE"
mkdir -p "$STAGE"

echo "[2/4] Copying binary and documentation"
cp Brain "$STAGE/Brain"
chmod 755 "$STAGE/Brain"
cp README.md CHANGELOG.md .env.example "$STAGE/"
cp scripts/release/INICIAR.sh scripts/release/STOP.sh "$STAGE/"
chmod 755 "$STAGE/INICIAR.sh" "$STAGE/STOP.sh"

cat > "$STAGE/README-GENERATED.txt" <<EOF
BRAIN / GORILLA V · ${VERSION} · ${PLATFORM}-${ARCH}
=====================================================

1. Extract the file into a folder with write permissions.
2. Run:  ./INICIAR.sh
   (opens the panel at http://127.0.0.1:8787)
3. Load your free keys in the "Keys" screen.
4. To stop:  ./STOP.sh

The binary already includes the embedded dashboard: it does not need Node or the src/ folder.
Data (catalog, usage, logs) is stored in ./data.

macOS: if the system blocks the binary, it means it is not signed or
notarized. The ad-hoc signature from build:unix only works on the machine where it was
compiled. Distribution requires Developer ID + notarization
(scripts/notarize-macos.sh).

Linux: there is no universal PE signature. Verify integrity with the published
SHA-256 and, if a key is available, the GPG signature (scripts/sign-release.sh).
EOF

echo "[3/4] Generating ${TARBALL}"
rm -f "$TARBALL"
tar -czf "$TARBALL" -C release "$NAME"

echo "[4/4] Checksum and signature"
if command -v sha256sum >/dev/null 2>&1; then
  (cd release && sha256sum "$(basename "$TARBALL")" > "$(basename "$TARBALL").sha256")
elif command -v shasum >/dev/null 2>&1; then
  (cd release && shasum -a 256 "$(basename "$TARBALL")" > "$(basename "$TARBALL").sha256")
else
  echo "Warning: no sha256sum/shasum available; no checksum was generated."
fi

if [ -n "${GPG_KEY_ID:-}" ] && command -v gpg >/dev/null 2>&1; then
  gpg --batch --yes --local-user "$GPG_KEY_ID" --armor \
    --detach-sign --output "${TARBALL}.asc" "$TARBALL"
  echo "GPG signature: ${TARBALL}.asc"
else
  echo "Without GPG_KEY_ID: SHA-256 checksum only."
fi

echo ""
echo "Package ready: $TARBALL"
ls -la "release/$(basename "$TARBALL")" "release/$(basename "$TARBALL").sha256" 2>/dev/null || true
