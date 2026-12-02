# Packages the source code for the distributor.
# Includes src, scripts (without artifacts), configuration and documentation.
# Excludes .env, data, node_modules, dist, release, the .exe and logs.
#
# Usage: powershell -ExecutionPolicy Bypass -File scripts\package-source.ps1

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$pkg = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
$version = $pkg.version
$name = "Brain-v$version-fuente"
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

Write-Host "[1/4] Preparing source folder..."
if (Test-Path $stage) { Remove-Item -LiteralPath $stage -Recurse -Force }
New-Item -ItemType Directory -Path $stage -Force | Out-Null

Write-Host "[2/4] Copying code and documentation..."
Copy-Item -LiteralPath (Join-Path $root 'src') -Destination $stage -Recurse
Copy-Item -LiteralPath (Join-Path $root 'scripts') -Destination $stage -Recurse
Copy-Item -LiteralPath (Join-Path $root 'package.json') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'package-lock.json') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'tsconfig.json') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root '.env.example') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root '.gitignore') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'README.md') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'CHANGELOG.md') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'AUDIT.md') -Destination $stage
Copy-Item -LiteralPath (Join-Path $root 'TECHNICAL-HANDOFF.md') -Destination $stage
if (Test-Path (Join-Path $root 'USER-GUIDE.md')) {
    Copy-Item -LiteralPath (Join-Path $root 'USER-GUIDE.md') -Destination $stage
}
foreach ($bat in 'start_brain.bat', 'INSTALL.bat') {
    if (Test-Path (Join-Path $root $bat)) { Copy-Item -LiteralPath (Join-Path $root $bat) -Destination $stage }
}
foreach ($sh in 'start.sh', 'install.sh') {
    if (Test-Path (Join-Path $root $sh)) { Copy-Item -LiteralPath (Join-Path $root $sh) -Destination $stage }
}
if (Test-Path (Join-Path $root 'START.vbs')) {
    Copy-Item -LiteralPath (Join-Path $root 'START.vbs') -Destination $stage
}

Write-Host "[3/4] Cleaning and verifying..."
Get-ChildItem -LiteralPath $stage -Recurse -File | Where-Object {
    $_.Name -match '\.(log|pid)$' -or $_.Name -eq '.env'
} | Remove-Item -Force

foreach ($forbidden in '.env', 'data', 'node_modules', 'dist', 'release', 'Brain.exe') {
    if (Test-Path (Join-Path $stage $forbidden)) { throw "The source package contains $forbidden" }
}

$envExample = Join-Path $stage '.env.example'
foreach ($line in Get-Content -LiteralPath $envExample) {
    if ($line -match '^\s*([A-Z_]+)\s*=\s*(.+)$') {
        $key = $Matches[1]
        $value = $Matches[2].Trim()
        if (($key -match '_API_KEY$' -or $key -eq 'BRAIN_TOKEN') -and $value.Length -gt 0) {
            throw "The .env template has a value in $key"
        }
    }
}

$fileCount = (Get-ChildItem -LiteralPath $stage -Recurse -File).Count
$sourceLines = (Get-ChildItem -LiteralPath (Join-Path $stage 'src') -Recurse -File |
    ForEach-Object { (Get-Content $_.FullName | Measure-Object -Line).Lines } |
    Measure-Object -Sum).Sum

Write-Host "[4/4] Generating $zip ..."
New-CleanZip -StageDir $stage -ZipPath $zip

$sizeMb = [math]::Round((Get-Item $zip).Length / 1MB, 1)
Write-Host ''
Write-Host "Source ready: $zip"
Write-Host "  $fileCount files · $sourceLines lines in src · $sizeMb MB · version $version"
