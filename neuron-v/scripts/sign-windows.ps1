# Authenticode signing of Brain.exe.
#
# Requires a code-signing certificate (public CA to avoid SmartScreen).
# Without a certificate no signature is possible: a self-signed certificate does NOT remove the warning.
#
# Usage:
#   powershell -File scripts\sign-windows.ps1 -PfxPath C:\path\certificate.pfx -PfxPassword "***"
#   powershell -File scripts\sign-windows.ps1 -Thumbprint ABC123...
#   powershell -File scripts\sign-windows.ps1            # uses the first certificate in the store
#
# For EV on a physical token or Azure Trusted Signing, use the provider's tool.

param(
    [string]$PfxPath = '',
    [string]$PfxPassword = '',
    [string]$Thumbprint = '',
    [string]$TimestampUrl = 'http://timestamp.digicert.com',
    [string]$File = 'Brain.exe'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$exe = Join-Path $root $File
if (-not (Test-Path $exe)) {
    throw "$File does not exist. Build it first with: npm run build"
}

function Find-SignTool {
    $onPath = Get-Command signtool.exe -ErrorAction SilentlyContinue
    if ($onPath) { return $onPath.Source }
    foreach ($base in @(
        (Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'),
        (Join-Path $env:ProgramFiles 'Windows Kits\10\bin')
    )) {
        if (-not (Test-Path $base)) { continue }
        $found = Get-ChildItem $base -Recurse -Filter signtool.exe -ErrorAction SilentlyContinue |
            Where-Object { $_.FullName -match '\\x64\\signtool\.exe$' } |
            Sort-Object FullName -Descending |
            Select-Object -First 1
        if ($found) { return $found.FullName }
    }
    return $null
}

$signTool = Find-SignTool
if (-not $signTool) {
    throw 'signtool.exe was not found. Install the Windows SDK (winget install Microsoft.WindowsSDK).'
}

$certArgs = @()
if ($PfxPath) {
    if (-not (Test-Path $PfxPath)) { throw "The certificate does not exist: $PfxPath" }
    $certArgs = @('/f', $PfxPath)
    if ($PfxPassword) { $certArgs += @('/p', $PfxPassword) }
} elseif ($Thumbprint) {
    $certArgs = @('/sha1', ($Thumbprint -replace '\s', ''))
} else {
    $cert = @(
        Get-ChildItem Cert:\CurrentUser\My -CodeSigningCert -ErrorAction SilentlyContinue
        Get-ChildItem Cert:\LocalMachine\My -CodeSigningCert -ErrorAction SilentlyContinue
    ) | Where-Object { $_.NotAfter -gt (Get-Date) } | Select-Object -First 1
    if (-not $cert) {
        throw @'
No code-signing certificate is available.

You need one issued by a CA (DigiCert, Sectigo, GlobalSign, etc.) and import it:
  - .pfx: pass it with -PfxPath (and -PfxPassword if it has a password)
  - store: import it and use -Thumbprint

A self-signed certificate does not avoid SmartScreen; only a CA certificate
with reputation (or a service like Azure Trusted Signing) does.
'@
    }
    $certArgs = @('/sha1', $cert.Thumbprint)
    Write-Host "Using certificate from the store: $($cert.Subject) [$($cert.Thumbprint)]"
}

Write-Host "[1/2] Signing $File ..."
& $signTool sign /fd SHA256 /tr $TimestampUrl /td SHA256 @certArgs $exe
if ($LASTEXITCODE -ne 0) { throw "signtool sign failed with code $LASTEXITCODE" }

Write-Host "[2/2] Verifying signature..."
& $signTool verify /pa /v $exe
if ($LASTEXITCODE -ne 0) { throw "signtool verify failed with code $LASTEXITCODE" }

Write-Host ''
Write-Host "Signed: $exe"
Get-AuthenticodeSignature $exe | Select-Object Status, StatusMessage, SignerCertificate | Format-List
