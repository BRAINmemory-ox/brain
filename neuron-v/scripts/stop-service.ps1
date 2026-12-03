$ErrorActionPreference = "SilentlyContinue"
$rootDir = Split-Path -Parent $PSScriptRoot

$port = 8787
$envFile = Join-Path $rootDir ".env"
if (Test-Path $envFile) {
    $line = Get-Content $envFile | Where-Object { $_ -match '^\s*PORT\s*=' } | Select-Object -Last 1
    if ($line) {
        $candidate = ($line -split '=', 2)[1].Trim()
        if ($candidate -match '^\d+$') { $port = [int]$candidate }
    }
}

$conn = Get-NetTCPConnection -LocalPort $port -ErrorAction SilentlyContinue
if ($conn) {
    $pids = $conn | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -gt 0 }
    foreach ($p in $pids) {
        Write-Host "Stopping BRAIN process with PID $p (port $port)..."
        Stop-Process -Id $p -Force
    }
    Write-Host "[OK] BRAIN stopped."
} else {
    Write-Host "BRAIN was not running on port $port."
}
