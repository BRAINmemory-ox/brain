# Launches Claude Code against BRAIN Pro.
# If port 8787 does not respond, it starts the server by itself.

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

function Test-Brain {
  try {
    Invoke-RestMethod 'http://127.0.0.1:8787/health' -TimeoutSec 2 | Out-Null
    return $true
  } catch {
    return $false
  }
}

if (-not (Test-Brain)) {
  Write-Host '  BRAIN is not responding: starting it in the background...' -ForegroundColor Yellow
  Start-Process -FilePath 'node' -ArgumentList 'src/index.ts' -WorkingDirectory $root -WindowStyle Hidden
  for ($i = 0; $i -lt 15; $i++) {
    Start-Sleep -Milliseconds 700
    if (Test-Brain) { break }
  }
}

if (-not (Test-Brain)) {
  Write-Host '  Could not start BRAIN. Run: npm start' -ForegroundColor Red
  exit 1
}

$env:ANTHROPIC_BASE_URL = 'http://127.0.0.1:8787'
$env:ANTHROPIC_AUTH_TOKEN = 'brain'
$env:ANTHROPIC_MODEL = 'neuron'

claude --settings "$env:USERPROFILE\.claude\settings.brain.json" @args
