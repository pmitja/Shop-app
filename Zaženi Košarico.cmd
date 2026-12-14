@echo off
cd /d "%~dp0"
if not exist local-dist\index.html (
    call npm.cmd run build
    if errorlevel 1 goto failed
)
start "" /b node tools/open-local.mjs
call npm.cmd start
if not errorlevel 1 exit /b
:failed
pause
