#!/usr/bin/env bash
# ======================================================================
#    🦍 BRAIN · GORILLA ENGINE (UNIFIED INDESTRUCTIBLE AI)
#    Universal Launcher for macOS and Linux
# ======================================================================

set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
cd "$DIR"

echo "======================================================================"
echo "   🦍 BRAIN · GORILLA ENGINE"
echo "   Starting sovereign service on http://127.0.0.1:8787"
echo "======================================================================"

# 1. Check Node.js
if ! command -v node >/dev/null 2>&1; then
    echo "[ERROR] Node.js is not installed."
    echo "Run first: ./install.sh"
    exit 1
fi

# 2. .env file
if [ ! -f ".env" ]; then
    if [ -f ".env.example" ]; then
        cp .env.example .env
        echo "[INFO] .env file initialized from .env.example"
    fi
fi

# 3. Check whether it is already running on port 8787
if lsof -Pi :8787 -sTCP:LISTEN -t >/dev/null 2>&1 ; then
    echo "[INFO] Brain is already active on port 8787."
else
    echo "[INFO] Starting Node.js server..."
    # Launch watchdog or server in the background
    nohup node scripts/watchdog.js > data/brain.log 2> data/brain_err.log &
    sleep 2
fi

# 4. Open browser depending on OS
URL="http://127.0.0.1:8787"
if command -v open >/dev/null 2>&1; then
    # macOS
    open "$URL"
elif command -v xdg-open >/dev/null 2>&1; then
    # Linux desktop
    xdg-open "$URL" >/dev/null 2>&1 &
fi

echo "======================================================================"
echo "  [OK] Brain is active at:"
echo "       $URL"
echo "       Single model: 'neuron'"
echo ""
echo "  Manage your free quota keys in the button:"
echo "  [🔑 My API Keys (Free Quotas)] of the web panel."
echo "======================================================================"
