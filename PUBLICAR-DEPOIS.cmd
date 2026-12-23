@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || (echo Instale Node.js 24 LTS e reabra este arquivo. & pause & exit /b 1)
node tools\deploy.mjs
pause
