@echo off
setlocal
cd /d "%~dp0"
python tools\setup_local.py
if errorlevel 1 goto failed
if exist backend\static\index.html goto serve
pushd web
call npm.cmd install --no-fund --no-audit
if errorlevel 1 goto failed
call npm.cmd run build
if errorlevel 1 goto failed
popd
:serve
python -u run.py --open
if errorlevel 1 goto failed
exit /b 0
:failed
echo Setup failed. Check README.md for Python and Node prerequisites.
pause
exit /b 1
