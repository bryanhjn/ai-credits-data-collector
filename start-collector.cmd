@echo off
setlocal

cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found in PATH.
  echo Please install Node.js 18+ and reopen terminal.
  pause
  exit /b 1
)

echo [INFO] Starting Copilot usage collector (scheduled mode)...
echo [INFO] Press Ctrl+C to stop.
echo.

node src\index.js
set EXIT_CODE=%ERRORLEVEL%

if not "%EXIT_CODE%"=="0" (
  echo.
  echo [ERROR] Collector exited with code %EXIT_CODE%.
  pause
)

exit /b %EXIT_CODE%
