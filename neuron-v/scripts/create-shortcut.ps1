$rootDir = Split-Path -Parent $PSScriptRoot
$ws = New-Object -ComObject WScript.Shell
$desktop = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktop "Brain.lnk"

$exe = Join-Path $rootDir "Brain.exe"
$bat = Join-Path $rootDir "start_brain.bat"

$shortcut = $ws.CreateShortcut($shortcutPath)
if (Test-Path $exe) {
    # We prefer the single binary: it starts without a console or installed Node.
    $shortcut.TargetPath = $exe
    $shortcut.Arguments = ""
} else {
    $shortcut.TargetPath = $bat
}
$shortcut.WorkingDirectory = $rootDir
$shortcut.Description = "Brain · NEURON Engine (Unified AI)"

$iconPath = Join-Path $rootDir "data\brain.ico"
if (Test-Path $iconPath) {
    $shortcut.IconLocation = "$iconPath,0"
} elseif (Test-Path (Join-Path $rootDir "data\openai_codex.ico")) {
    $shortcut.IconLocation = "$(Join-Path $rootDir 'data\openai_codex.ico'),0"
}

$shortcut.Save()
Write-Host "[OK] Brain shortcut created on the Desktop: $shortcutPath"
