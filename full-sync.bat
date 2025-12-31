@echo off
title FitNix Sync Script - Full Sync
echo ========================================
echo FitNix Sync Script - Full Sync Mode
echo ========================================
echo.
echo This will fetch ALL data from the device
echo (ignoring last sync time)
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

REM Run the sync script in full sync mode
node sync.js --full-sync

echo.
pause



