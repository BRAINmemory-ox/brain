@echo off
title Brain · NEURON ENGINE
setlocal enabledelayedexpansion

cd /d "%~dp0"

echo ======================================================================
echo    BRAIN · GORILLA ENGINE (UNIFIED AI)
echo ======================================================================
echo.

:: Configured port (default 8787)
set "PORT=8787"
if exist ".env" (
    for /f "tokens=1,2 delims==" %%A in ('findstr /b /c:"PORT=" .env 2^>nul') do set "PORT=%%B"
)

:: 1. Prefer the single binary if it exists (does not require Node installed)
if exist "Brain.exe" (
    netstat -ano | findstr /i /r /c:":!PORT! .*LISTENING" >nul 2>&1
    if not errorlevel 1 (
        echo [INFO] Brain is already active on port !PORT!.
    ) else (
        echo [INFO] Starting Brain.exe ^(supervisor^) on port !PORT!...
        start "" "Brain.exe" --supervise
        ping -n 4 127.0.0.1 >nul
    )
    start "" explorer.exe "http://127.0.0.1:!PORT!"
    echo.
    echo [OK] Brain is ready at http://127.0.0.1:!PORT!
    echo      Single model: "neuron"
    ping -n 5 127.0.0.1 >nul
    exit /b 0
)

:: 2. Development mode with Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [ERROR] Neither Node.js nor Brain.exe was found.
    echo Run INSTALL.bat first, or build with: npm run build
    pause
    exit /b 1
)

if not exist ".env" (
    if exist ".env.example" (
        copy /y ".env.example" ".env" >nul
        echo [INFO] .env file initialized from .env.example
    )
)

echo [INFO] Starting Brain engine on port !PORT!...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\start-service.ps1"

echo [INFO] Opening control panel in your browser...
start "" explorer.exe "http://127.0.0.1:!PORT!"

echo.
echo ======================================================================
echo   [OK] Brain is ready and listening at:
echo        http://127.0.0.1:!PORT!
echo        Single model: "neuron"
echo.
echo   To connect your free API keys, use the button:
echo   [My API Keys] in the web interface.
echo ======================================================================
echo.
ping -n 6 127.0.0.1 >nul
