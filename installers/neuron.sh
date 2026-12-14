#!/usr/bin/env bash
# NEURON launcher — configures a compatible client for this shell and starts it.
# Usage:  curl -fsSL https://brain.archi/memory/neuron.sh | bash -s <tool> <key>
# Tools: claude | codex | antigravity | aider | cursor | cline
set -eu

TOOL="${1:-}"
KEY="${2:-${NEURON_KEY:-}}"
BASE="${NEURON_BASE:-https://brain.archi}"

if [ -z "$TOOL" ] || [ -z "$KEY" ]; then
  cat <<TXT
Neuron launcher

  curl -fsSL $BASE/memory/neuron.sh | bash -s claude brn_xxx

tools: claude  codex  antigravity  aider

It sets the address and the key for this shell only, then runs the tool.
Supported CLIs install on first use. Existing Codex and Antigravity configuration is left unchanged.
TXT
  exit 1
fi

shift 2 || true
ARGS="$*"

have() { command -v "$1" >/dev/null 2>&1; }

install_npm() {
  have npm || {
    echo "Neuron: npm is required to install $1." >&2
    echo "         Install Node.js first: https://nodejs.org" >&2
    exit 127
  }
  echo "Neuron: installing $1 (first time only)…" >&2
  npm install -g "$2" >/dev/null 2>&1 || {
    echo "Neuron: could not install $1. Run it yourself: npm install -g $2" >&2
    exit 1
  }
}

need() {
  have "$1" && return 0
  case "$1" in
    claude) install_npm claude "@anthropic-ai/claude-code" ;;
    codex)  install_npm codex "@openai/codex" ;;
    cursor-agent) install_npm cursor-agent "@cursor/cli" ;;
    *) echo "Neuron: '$1' is not installed. $2" >&2; exit 127 ;;
  esac
  have "$1" || { echo "Neuron: '$1' still not found after install. $2" >&2; exit 127; }
}

case "$BASE" in
  *'"'*|*"'"*|*' '*)
    echo "Neuron: invalid NEURON_BASE." >&2
    exit 2
    ;;
esac

merge_agy_settings() {
  _src="$1"
  _dst="$2"
  if have python3; then
    python3 - "$_src" "$_dst" <<'PY'
import json, os, sys
src, dst = sys.argv[1], sys.argv[2]
data = {}
if os.path.exists(src):
    with open(src, encoding="utf-8") as f:
        text = f.read()
    if text.strip():
        data = json.loads(text)
if not isinstance(data, dict):
    raise SystemExit("Neuron: Antigravity settings must be a JSON object.")
cfg = data.setdefault("customModelsConfig", {})
if not isinstance(cfg, dict):
    raise SystemExit("Neuron: customModelsConfig must be a JSON object.")
models = cfg.setdefault("customModels", {})
if not isinstance(models, dict):
    raise SystemExit("Neuron: customModels must be a JSON object.")
data["modelProvider"] = "gemini"
models["neuron"] = {
    "modelName": "gemini-api://neuron",
    "label": "NEURON",
    "toolFormatterType": "TOOL_FORMATTER_TYPE_NONE",
}
with open(dst, "w", encoding="utf-8") as f:
    json.dump(data, f, indent=2)
    f.write("\n")
os.chmod(dst, 0o600)
PY
  elif have node; then
    node - "$_src" "$_dst" <<'JS'
const fs = require('fs');
const [src, dst] = process.argv.slice(2);
let data = {};
if (fs.existsSync(src)) {
  const text = fs.readFileSync(src, 'utf8');
  if (text.trim()) data = JSON.parse(text);
}
const isObject = v => v && typeof v === 'object' && !Array.isArray(v);
if (!isObject(data)) throw new Error('Neuron: Antigravity settings must be a JSON object.');
data.customModelsConfig ??= {};
if (!isObject(data.customModelsConfig)) throw new Error('Neuron: customModelsConfig must be a JSON object.');
data.customModelsConfig.customModels ??= {};
if (!isObject(data.customModelsConfig.customModels)) throw new Error('Neuron: customModels must be a JSON object.');
data.modelProvider = 'gemini';
data.customModelsConfig.customModels.neuron = {
  modelName: 'gemini-api://neuron',
  label: 'NEURON',
  toolFormatterType: 'TOOL_FORMATTER_TYPE_NONE'
};
fs.writeFileSync(dst, JSON.stringify(data, null, 2) + '\n', { mode: 0o600 });
fs.chmodSync(dst, 0o600);
JS
  else
    echo "Neuron: python3 or node is required to merge Antigravity settings safely." >&2
    return 127
  fi
}

case "$TOOL" in
  claude)
    need claude "Install it first: https://www.anthropic.com/claude-code"
    export ANTHROPIC_BASE_URL="$BASE"
    export ANTHROPIC_AUTH_TOKEN="$KEY"
    export ANTHROPIC_MODEL="neuron"
    echo "Neuron: starting Claude Code as 'neuron'…"
    exec claude $ARGS
    ;;
  codex)
    need codex "Install it first: https://github.com/openai/codex"
    export BRAIN_API_KEY="$KEY"
    echo "Neuron: starting Codex as 'neuron'…"
    exec codex --model neuron \
      -c 'model_provider="brain"' \
      -c 'model_providers.brain.name="BRAIN"' \
      -c "model_providers.brain.base_url=\"$BASE/v1\"" \
      -c 'model_providers.brain.env_key="BRAIN_API_KEY"' \
      -c 'model_providers.brain.wire_api="responses"' \
      -c 'model_providers.brain.requires_openai_auth=false' \
      -c 'model_providers.brain.supports_websockets=false' \
      "$@"
    ;;
  aider)
    if ! have aider; then
      have pipx && { echo "Neuron: installing aider (first time only)…" >&2; pipx install aider-chat >/dev/null 2>&1 || true; }
      have aider || { echo "Neuron: install it with 'pipx install aider-chat' or see https://aider.chat" >&2; exit 127; }
    fi
    export OPENAI_API_BASE="$BASE/v1"
    export OPENAI_API_KEY="$KEY"
    echo "Neuron: starting Aider as 'neuron'…"
    exec aider --model openai/neuron $ARGS
    ;;
  agy|antigravity)
    need agy "Install Antigravity CLI first: https://antigravity.google"
    [ -n "${HOME:-}" ] || { echo "Neuron: HOME is not set." >&2; exit 1; }
    agy_tmp="$(mktemp -d "${TMPDIR:-/tmp}/brain-agy.XXXXXX")"
    chmod 700 "$agy_tmp"
    trap 'rm -rf "$agy_tmp"' EXIT
    merge_agy_settings "$HOME/.gemini/antigravity-cli/settings.json" "$agy_tmp/settings.json"
    export GOOGLE_GEMINI_BASE_URL="$BASE"
    export GEMINI_API_KEY="$KEY"
    echo "Neuron: starting Antigravity CLI as 'neuron'…"
    agy --settings "$agy_tmp/settings.json" --model neuron "$@"
    ;;
  cursor|cursor-agent)
    need cursor-agent "Install it first: https://cursor.com"
    export OPENAI_BASE_URL="$BASE/v1"
    export OPENAI_API_KEY="$KEY"
    echo "Neuron: starting cursor-agent as 'neuron'…"
    exec cursor-agent --model neuron $ARGS
    ;;
  cline)
    cat <<TXT
Cline runs inside VS Code, so there is nothing to launch from a shell.

  API Provider : OpenAI Compatible
  Base URL     : $BASE/v1
  API Key      : $KEY
  Model ID     : neuron

Install Cline in VS Code, open Settings → API Configuration and paste that.
TXT
    exit 0
    ;;
  *)
    echo "Neuron: unknown tool '$TOOL'. Use claude, codex, antigravity or aider." >&2
    exit 2
    ;;
esac
