@echo off
title VayuMitra Local Server (http://localhost:3000)
cd /d "%~dp0"
echo Building Tailwind CSS...
call npm.cmd run build:css
if errorlevel 1 (
  echo CSS build failed. Run "npm.cmd install" first if node_modules is missing.
  pause
  exit /b 1
)
echo Starting VayuMitra server at http://localhost:3000 ...
start "" http://localhost:3000
node server/index.js
pause
