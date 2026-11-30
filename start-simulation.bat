@echo off
setlocal EnableDelayedExpansion
title PPE Monitoring - SIMULATION
cd /d "%~dp0"

echo ============================================================
echo   PPE MONITORING SYSTEM - LAUNCHER
echo ============================================================
echo.

REM ---- 1. Find Python -------------------------------------------------
set "PYEXE="
where py >nul 2>nul
if %errorlevel%==0 (
    py -3.12 -c "print(1)" >nul 2>nul
    if !errorlevel!==0 (
        set "PYEXE=py -3.12"
    ) else (
        set "PYEXE=py"
    )
) else (
    where python >nul 2>nul
    if !errorlevel!==0 (
        set "PYEXE=python"
    )
)

if "!PYEXE!"=="" (
    echo [ERROR] Python was not found on this computer.
    echo Install Python 3.12 from https://www.python.org/downloads/
    echo   or run:  winget install --id Python.Python.3.12 -e
    echo Then double-click this file again.
    echo.
    pause
    exit /b 1
)

echo [OK] Using Python: !PYEXE!

REM ---- 2. Create a virtual environment on first run --------------------
if not exist ".venv\Scripts\python.exe" (
    echo.
    echo [SETUP] First run detected - creating a local Python environment...
    !PYEXE! -m venv .venv
    if errorlevel 1 (
        echo [ERROR] Could not create the virtual environment.
        pause
        exit /b 1
    )
)

set "VENV_PY=%~dp0.venv\Scripts\python.exe"

REM ---- 3. Install dependencies on first run (or if marker is missing) --
if not exist ".venv\.deps_installed" (
    echo.
    echo [SETUP] Installing required packages - this can take a few minutes...
    "%VENV_PY%" -m pip install --upgrade pip >nul
    if exist "requirements.lock" (
        "%VENV_PY%" -m pip install --require-hashes -r requirements.lock
    ) else (
        "%VENV_PY%" -m pip install -r requirements-dev.lock
    )
    if errorlevel 1 (
        echo [ERROR] Package installation failed. See the messages above.
        pause
        exit /b 1
    )
    "%VENV_PY%" -m pip install --no-deps -e .
    if errorlevel 1 (
        echo [ERROR] Could not install the host package.
        pause
        exit /b 1
    )
    echo done> ".venv\.deps_installed"
    echo [OK] Packages installed.
)

REM ---- 4. Read the port the host will bind to (default 8420) -----------
set "PPE_PORT=8420"
set "PPE_HOST=127.0.0.1"
if exist "host\config\settings.local.json" (
    for /f "usebackq tokens=2 delims=:, " %%p in (`findstr /r "bind_port" "host\config\settings.local.json"`) do set "PPE_PORT=%%p"
) else if exist "host\config\settings.json" (
    for /f "usebackq tokens=2 delims=:, " %%p in (`findstr /r "bind_port" "host\config\settings.json"`) do set "PPE_PORT=%%p"
)

REM strip any trailing characters that aren't digits
set "PPE_PORT=%PPE_PORT: =%"

echo.
echo ============================================================
echo   Starting the PPE Monitoring host (simulated data mode)
echo.
echo   Once it says "Uvicorn running", open this in your browser:
echo.
echo       http://%PPE_HOST%:%PPE_PORT%
echo.
echo   Keep this window open while you use the dashboard.
echo   Close this window (or press CTRL+C) to stop the system.
echo ============================================================
echo.

"%VENV_PY%" -m ppe_host.main --mode SIMULATOR

echo.
echo ------------------------------------------------------------
echo The PPE Monitoring host has stopped.
echo ------------------------------------------------------------
pause
