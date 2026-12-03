#!/usr/bin/env bash
# Generates SHA256SUMS for the release artifacts and, if a key is available, signs with GPG.
#
# Usage:
#   scripts/sign-release.sh                     # all artifacts
#   GPG_KEY_ID=tu@correo scripts/sign-release.sh
#
# On Linux there is no universal PE signature: integrity is published with SHA-256
# and a detached GPG signature over the checksums file.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/release"

if [ "$#" -gt 0 ]; then
  FILES=("$@")
else
  shopt -s nullglob
  FILES=(*.zip *.tar.gz *.exe)
  shopt -u nullglob
fi

if [ "${#FILES[@]}" -eq 0 ]; then
  echo "No artifacts in release/."
  exit 1
fi

if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "${FILES[@]}" > SHA256SUMS
elif command -v shasum >/dev/null 2>&1; then
  shasum -a 256 "${FILES[@]}" > SHA256SUMS
else
  echo "No sha256sum or shasum available."
  exit 1
fi

echo "SHA-256:"
cat SHA256SUMS

if [ -n "${GPG_KEY_ID:-}" ]; then
  if ! command -v gpg >/dev/null 2>&1; then
    echo "GPG_KEY_ID is set but gpg is not installed."
    exit 1
  fi
  if ! gpg --list-secret-keys "$GPG_KEY_ID" >/dev/null 2>&1; then
    echo "No secret key for $GPG_KEY_ID."
    exit 1
  fi
  gpg --batch --yes --local-user "$GPG_KEY_ID" --armor \
    --detach-sign --output SHA256SUMS.asc SHA256SUMS
  echo ""
  echo "GPG signature: release/SHA256SUMS.asc"
else
  echo ""
  echo "Without GPG_KEY_ID: checksums only. To sign:"
  echo "  GPG_KEY_ID=tu@correo scripts/sign-release.sh"
fi
