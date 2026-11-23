@echo off
cd /d "%~dp0"
if not exist "node_modules\electron\dist\electron.exe" call npm install --cache "%TEMP%\npm-cache-studio" --no-audit --no-fund
start "" "node_modules\electron\dist\electron.exe" .
