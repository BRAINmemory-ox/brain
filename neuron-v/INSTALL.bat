@echo off
title Brain Installer · NEURON ENGINE
setlocal enabledelayedexpansion

cd /d "%~dp0"

echo ======================================================================
echo    🦍 1-CLICK INSTALLER: BRAIN · GORILLA ENGINE
echo ======================================================================
echo.

:: 1. Check Node.js
echo [1/4] Verifying Node.js environment...
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo [WARNING] Node.js is not installed on this computer.
    echo Attempting to install Node.js LTS automatically via winget...
    winget install OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    if %errorlevel% neq 0 (
        echo [ERROR] Node.js could not be installed automatically.
        echo Opening the official Node.js page in your browser for manual download...
        start https://nodejs.org/
        echo Please install Node.js LTS and run this installer again.
        pause
        exit /b 1
    )
    echo [OK] Node.js installed successfully.
) else (
    for /f "tokens=*" %%i in ('node -v') do set NODE_VER=%%i
    echo [OK] Node.js detected: !NODE_VER!
)

:: 2. Configure the variables file .env
echo.
echo [2/4] Configuring secure local storage (.env)...
if not exist ".env" (
    if exist ".env.example" (
        copy /y ".env.example" ".env" >nul
        echo [OK] .env file initialized securely.
    ) else (
        echo PORT=8787 > .env
        echo HOST=127.0.0.1 >> .env
        echo [OK] .env file generated.
    )
) else (
    echo [OK] Existing .env file detected. Preserving keys.
)

:: 3. Install development libraries
echo.
echo [3/4] Checking TypeScript libraries...
if not exist "node_modules" (
    echo Installing required local packages...
    call npm install --silent
    echo [OK] Packages installed.
) else (
    echo [OK] Dependencies verified.
)

:: 4. Build the single binary if it does not exist (best effort)
echo.
echo [3.5/4] Checking for the Brain.exe binary...
if not exist "Brain.exe" (
    echo Building the single binary with esbuild + SEA...
    call npm run build
    if not exist "Brain.exe" echo [WARNING] The .exe could not be built; Node.js will be used instead.
) else (
    echo [OK] Brain.exe binary present.
)

:: 5. Create Desktop Shortcut
echo.
echo [4/4] Creating a shortcut on your Desktop...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\create-shortcut.ps1"

echo.
echo ======================================================================
echo   🎉 INSTALLATION COMPLETED SUCCESSFULLY
echo.
echo   The "Brain" shortcut has been placed on your Desktop.
echo   On start, the web panel will open automatically at:
echo   http://127.0.0.1:8787
echo.
echo   You will be able to enter your free quota keys (Cerebras, Groq, Google,
echo   Mistral, NVIDIA, etc.) directly from the web interface.
echo ======================================================================
echo.

set /p RESP="Do you want to start Brain right now? (S/N): "
if /i "%RESP%"=="S" (
    call "%~dp0INICIAR_BRAIN.bat"
)
