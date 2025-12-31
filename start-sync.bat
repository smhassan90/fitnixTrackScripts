@echo off
title FitNix Sync Script - Running
echo ========================================
echo FitNix Sync Script - Continuous Mode
echo ========================================
echo.
echo Press Ctrl+C to stop
echo.

REM Change to script directory
cd /d "%~dp0"

REM Check if config.json exists
if not exist "config.json" (
    echo ERROR: config.json not found!
    echo Please run setup.bat first or create config.json manually.
    echo.
    pause
    exit /b 1
)

REM Run the sync script in continuous mode
node sync.js --continuous

pause


