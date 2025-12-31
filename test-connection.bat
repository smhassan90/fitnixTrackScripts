@echo off
title Test Device Connection
echo ========================================
echo ZKTeco Device Connection Test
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

REM Run the connection test
node test-connection.js

echo.
pause

