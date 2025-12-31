@echo off
title Get Device Information
echo ========================================
echo ZKTeco Device Information Tool
echo ========================================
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

REM Run the device info script
node get-device-info.js

echo.
pause



