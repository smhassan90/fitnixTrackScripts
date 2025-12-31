@echo off
echo ========================================
echo FitNix Sync Script - Setup
echo ========================================
echo.

REM Check if Node.js is installed
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo ERROR: Node.js is not installed!
    echo Please install Node.js from https://nodejs.org/
    echo.
    pause
    exit /b 1
)

echo [1/3] Node.js found: 
node --version
echo.

REM Check if config.json exists
if not exist "config.json" (
    echo [2/3] Creating config.json from template...
    copy config.example.json config.json >nul
    echo.
    echo IMPORTANT: Please edit config.json with your actual settings!
    echo.
) else (
    echo [2/3] config.json already exists
    echo.
)

REM Install dependencies
echo [3/3] Installing dependencies...
call npm install
echo.

if %ERRORLEVEL% EQU 0 (
    echo ========================================
    echo Setup completed successfully!
    echo ========================================
    echo.
    echo Next steps:
    echo 1. Edit config.json with your settings
    echo 2. Test with: npm run sync
    echo 3. Set up Task Scheduler for automatic runs
    echo.
    echo See DEPLOYMENT_GUIDE.md for detailed instructions.
    echo.
) else (
    echo ========================================
    echo Setup failed!
    echo ========================================
    echo.
    echo Please check the error messages above.
    echo.
)

pause


