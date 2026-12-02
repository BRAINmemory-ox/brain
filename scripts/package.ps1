# Packages the redistributable version of Brain:
#   - copies only what is needed (exe, docs, .env template, launchers)
#   - NEVER includes .env, data/, logs, node_modules or sources
#   - verifies that there are no keys and generates the .zip
#
# Usage:  powershell -ExecutionPolicy Bypass -File scripts\package.ps1

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$pkg = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
$version = $pkg.version
$name = "Brain-v$version-win64"
$release = Join-Path $root 'release'
$stage = Join-Path $release $name
$zip = Join-Path $release "$name.zip"

function New-CleanZip {
    param([string]$StageDir, [string]$ZipPath)
    Add-Type -AssemblyName System.IO.Compression
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $base = (Resolve-Path -LiteralPath $StageDir).Path
    $parent = Split-Path -Parent $base
    if (Test-Path -LiteralPath $ZipPath) { Remove-Item -LiteralPath $ZipPath -Force }
    $stream = [System.IO.File]::Open($ZipPath, [System.IO.FileMode]::CreateNew)
    $archive = New-Object System.IO.Compression.ZipArchive($stream, [System.IO.Compression.ZipArchiveMode]::Create)
    try {
        Get-ChildItem -LiteralPath $base -Recurse -File | ForEach-Object {
            $rel = $_.FullName.Substring($parent.Length)
            if ($rel.StartsWith('\') -or $rel.StartsWith('/')) { $rel = $rel.Substring(1) }
            $entry = $archive.CreateEntry(($rel -replace '\\', '/'), [System.IO.Compression.CompressionLevel]::Optimal)
            $entry.LastWriteTime = $_.LastWriteTime
            $out = $entry.Open()
            $in = [System.IO.File]::OpenRead($_.FullName)
            try { $in.CopyTo($out) } finally { $in.Dispose(); $out.Dispose() }
        }
    } finally {
        $archive.Dispose()
        $stream.Dispose()
    }
}

if (-not (Test-Path (Join-Path $root 'Brain.exe'))) {
    throw 'Brain.exe is missing. Build it first with: npm run build'
}

Write-Host "[1/4] Preparing clean folder..."
if (Test-Path $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
New-Item -ItemType Directory -Path $stage -Force | Out-Null

Write-Host "[2/4] Copying files..."
Copy-Item -LiteralPath (Join-Path $root 'Brain.exe') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'README.md') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'CHANGELOG.md') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root '.env.example') -Destination (Join-Path $stage '.env.example')
Copy-Item -LiteralPath (Join-Path $root 'scripts\release\INICIAR.bat') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'scripts\release\START.vbs') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'scripts\release\STOP.bat') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'scripts\release\README-GENERATED.txt') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'scripts\release\CREAR-ACCESO-DIRECTO.bat') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'scripts\release\brain.ico') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'scripts\release\USER-GUIDE.md') -Destination $stage

Write-Host "[3/4] Verifying that no data or keys leak..."
$forbidden = @('.env', 'data', 'node_modules', 'src', 'dist', 'scripts')
foreach ($item in $forbidden) {
    $path = Join-Path $stage $item
    if (Test-Path $path) { throw "The package contains something it should not: $item" }
}

# The .env template must have all keys empty.
$envExample = Join-Path $stage '.env.example'
foreach ($line in Get-Content -LiteralPath $envExample) {
    if ($line -match '^\s*([A-Z_]+)\s*=\s*(.+)$') {
        $key = $Matches[1]
        $value = $Matches[2].Trim()
        if (($key -match '_API_KEY$' -or $key -eq 'BRAIN_TOKEN') -and $value.Length -gt 0) {
            throw "The .env template has a value in $key. It must be empty."
        }
    }
}

$exeBytes = [System.IO.File]::ReadAllBytes((Join-Path $stage 'Brain.exe'))
$exeText = [System.Text.Encoding]::ASCII.GetString($exeBytes)
if ($exeText -match 'CEREBRAS_API_KEY=[A-Za-z0-9]{20,}') {
    throw 'The .exe appears to contain an embedded key. Aborted.'
}

Write-Host "[4/4] Generating $zip ..."
New-CleanZip -StageDir $stage -ZipPath $zip

$entries = [System.IO.Compression.ZipFile]::OpenRead($zip)
$count = $entries.Entries.Count
$entries.Dispose()

$sizeMb = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Write-Host ''
Write-Host "Package ready: $zip"
Write-Host "  $count files · $sizeMb MB · version $version"
Get-ChildItem -LiteralPath $stage | Select-Object Name, @{n='MB'; e = { [math]::Round($_.Length / 1MB, 2) } } | Format-Table -AutoSize
