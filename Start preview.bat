@echo off
setlocal
cd /d "%~dp0"

title Skill Radar Preview - close this window to stop
set "PORT=4173"
set "URL=http://127.0.0.1:%PORT%/"

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js not found. Please install Node.js 20+ first.
  echo Download: https://nodejs.org/
  pause
  exit /b 1
)

if not exist "scripts\serve.mjs" (
  echo [ERROR] scripts\serve.mjs not found.
  echo Please put this file in the Skill Radar project root.
  pause
  exit /b 1
)

rem If the preview server is already running, just open the browser.
netstat -ano | findstr ":%PORT%" | findstr "LISTENING" >nul
if not errorlevel 1 (
  start "" "%URL%"
  exit /b 0
)

echo Starting Skill Radar preview on %URL% ...
echo.
echo Keep this window open while using the site.
echo Close this window or press Ctrl+C to stop the server.
echo.

rem Open the browser after a short delay, while the server runs below.
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process '%URL%'"

node scripts\serve.mjs

echo.
echo Server stopped.
pause
