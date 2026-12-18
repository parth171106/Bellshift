@echo off
setlocal
cd /d "%~dp0"
python tools\setup_local.py && python tools\proof.py
pause
