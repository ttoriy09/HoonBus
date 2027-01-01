@echo off
cd /d "%~dp0"
if not exist .venv\Scripts\python.exe (
  echo Python virtual environment is missing.
  echo Follow README-LOCAL-WINDOWS.md first.
  pause
  exit /b 1
)
set HOONVERSE_FORCE_CPU=1
.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 7860
pause
