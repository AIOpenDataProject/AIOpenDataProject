@echo off
setlocal
cd /d "%~dp0"
".venv\Scripts\python.exe" -m server.run_local --port 8001
if errorlevel 1 pause
endlocal
