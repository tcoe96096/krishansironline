@echo off
setlocal DisableDelayedExpansion
cd /d "%SystemRoot%"
node.exe -e "const [major,minor]=process.versions.node.split('.').map(Number); if(major<22 || (major===22 && minor<18)) process.exit(1)" >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 LTS from https://nodejs.org/ and reopen this file.
  pause
  exit /b 1
)
node.exe "%~dp0setup-desktop.mjs"
set "KSOL_EXIT=%ERRORLEVEL%"
pause
exit /b %KSOL_EXIT%
