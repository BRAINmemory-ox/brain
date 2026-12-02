# Launches Codex CLI connected to BRAIN (v0.2.0-PRO)
$ErrorActionPreference = 'Continue'
$root = "C:\Users\nonam\Desktop\PROYECTOS\BRAIN"

function Test-Brain {
  try {
    $res = Invoke-RestMethod 'http://127.0.0.1:8787/health' -TimeoutSec 2
    return ($res.status -eq 'ok')
  } catch {
    return $false
  }
}

Write-Host "================================================================" -ForegroundColor Cyan
Write-Host "  * CODEX CLI - BRAIN PRO ENGINE" -ForegroundColor Green
Write-Host "================================================================" -ForegroundColor Cyan

if (-not (Test-Brain)) {
  Write-Host "  [i] BRAIN is not running. Starting it in the background..." -ForegroundColor Yellow
  Start-Process -FilePath "node" -ArgumentList "src/index.ts" -WorkingDirectory $root -WindowStyle Hidden
  for ($i = 0; $i -lt 15; $i++) {
    Start-Sleep -Milliseconds 600
    if (Test-Brain) { break }
  }
}

if (-not (Test-Brain)) {
  Write-Host "  [!] Could not connect to BRAIN at 127.0.0.1:8787." -ForegroundColor Red
  Write-Host "      Start BRAIN by running BRAIN_START.bat on your Desktop." -ForegroundColor Yellow
  Read-Host "Press Enter to exit..."
  exit 1
}

Write-Host "  [OK] BRAIN active at http://127.0.0.1:8787" -ForegroundColor Green
Write-Host "  [OK] Launching Codex with profile 'brain' (wire_api=responses)..." -ForegroundColor Green
Write-Host ""

codex --profile brain @args
