@echo off
rem Double-click to run the app on your iPhone. See README.md.
cd /d "%~dp0"
title Press Pause

where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a===22&&b>=13||a===24&&b>=3||a>=26&&a%%2===0?0:1)"
if errorlevel 1 goto nonode

echo Checking the app's parts. The first time takes a few minutes.
call npm install --no-fund --no-audit
if errorlevel 1 goto failed

call npx expo whoami
if not errorlevel 1 goto start
echo.
echo Sign in with your free Expo account. A browser window will open.
echo Use the same account in Expo Go on your iPhone.
call npx expo login
if errorlevel 1 goto failed

:start
echo.
echo When the QR code appears, point your iPhone camera at it.
echo Keep this window open while you use the app. Close it to stop.
echo.
call npx expo start
goto end

:nonode
echo This needs Node.js, version 24 LTS. Install it from https://nodejs.org
echo and then double-click this file again.
goto end

:failed
echo.
echo Something went wrong. The message above says what. Copy it to Claude.

:end
pause
