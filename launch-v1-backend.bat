@echo off
setlocal
cd /d "%~dp0"
set "KOKORO_MODEL_DIR=%~dp0"
set "KOKORO_OUTPUT_DIR=%~dp0outputs\v1"
"%~dp0.venv\Scripts\python.exe" -m backend
pause
