$ErrorActionPreference = "Stop"
$rootDir = Split-Path -Parent $PSScriptRoot

# Reads the actual port from .env (if it exists) so as not to assume 8787.
$port = 8787
$envFile = Join-Path $rootDir ".env"
if (Test-Path $envFile) {
    $line = Get-Content $envFile | Where-Object { $_ -match '^\s*PORT\s*=' } | Select-Object -Last 1
    if ($line) {
        $candidate = ($line -split '=', 2)[1].Trim()
        if ($candidate -match '^\d+$') { $port = [int]$candidate }
    }
}

Write-Host "Checking whether BRAIN is already running on port $port..."
$conn = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
if ($conn) {
    Write-Host "BRAIN is already active on port $port (PID: $($conn[0].OwningProcess))."
    exit 0
}

Write-Host "Starting BRAIN with the watchdog supervisor in a persistent background..."
$logDir = Join-Path $rootDir "data"
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir | Out-Null }
$logFile = Join-Path $logDir "brain.log"

$p = Start-Process -FilePath "node" `
    -ArgumentList "scripts/watchdog.js" `
    -WorkingDirectory $rootDir `
    -RedirectStandardOutput $logFile `
    -RedirectStandardError (Join-Path $logDir "brain_err.log") `
    -WindowStyle Hidden `
    -PassThru

Write-Host "Process launched with PID: $($p.Id). Waiting for confirmation..."
Start-Sleep -Seconds 3

$conn = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
if ($conn) {
    Write-Host "[OK] BRAIN is active and protected at http://127.0.0.1:$port"
} else {
    Write-Host "Checking logs..."
    if (Test-Path $logFile) { Get-Content $logFile -Tail 15 }
}
