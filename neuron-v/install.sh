#!/usr/bin/env bash
# ======================================================================
#    🦍 1-CLICK INSTALLER: BRAIN · GORILLA ENGINE
#    For macOS and Linux
# ======================================================================

set -e

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" >/dev/null 2>&1 && pwd)"
cd "$DIR"

echo "======================================================================"
echo "   🦍 BRAIN INSTALLER · GORILLA ENGINE (macOS / Linux)"
echo "======================================================================"

# 1. Check Node.js
echo "[1/4] Verifying Node.js..."
if ! command -v node >/dev/null 2>&1; then
    echo "[WARNING] Node.js is not installed."
    if [[ "$OSTYPE" == "darwin"* ]]; then
        echo "macOS detected."
        if command -v brew >/dev/null 2>&1; then
            echo "Installing Node.js via Homebrew..."
            brew install node
        else
            echo "Download and install Node.js LTS from: https://nodejs.org/"
            exit 1
        fi
    else
        echo "Linux detected."
        echo "Please install Node.js LTS through your package manager:"
        echo "  Debian/Ubuntu: sudo apt-get update && sudo apt-get install -y nodejs npm"
        echo "  Fedora: sudo dnf install -y nodejs npm"
        echo "  Arch: sudo pacman -S nodejs npm"
        exit 1
    fi
else
    echo "[OK] Node.js detected: $(node -v)"
fi

# 2. Configure .env
echo ""
echo "[2/4] Configuring secure local storage (.env)..."
if [ ! -f ".env" ]; then
    if [ -f ".env.example" ]; then
        cp .env.example .env
        echo "[OK] .env file initialized."
    else
        echo "PORT=8787" > .env
        echo "HOST=127.0.0.1" >> .env
        echo "[OK] .env file generated."
    fi
else
    echo "[OK] Existing .env file detected. Preserving keys."
fi

# 3. Execution permissions for scripts
echo ""
echo "[3/4] Assigning permissions to the scripts..."
chmod +x start.sh install.sh 2>/dev/null || true
echo "[OK] Permissions assigned."

# 4. Install dependencies if missing
echo ""
echo "[4/4] Checking local dependencies..."
if [ ! -d "node_modules" ]; then
    echo "Installing local packages..."
    npm install --silent
    echo "[OK] Dependencies installed."
else
    echo "[OK] Dependencies up to date."
fi

echo ""
echo "======================================================================"
echo "  🎉 INSTALLATION COMPLETED SUCCESSFULLY"
echo ""
echo "  To start Brain, run:"
echo "    ./start.sh"
echo ""
echo "  Your browser will open at http://127.0.0.1:8787"
echo "======================================================================"

read -p "Do you want to start Brain now? (s/n): " RESP
if [[ "$RESP" =~ ^[sS]$ ]]; then
    ./start.sh
fi
