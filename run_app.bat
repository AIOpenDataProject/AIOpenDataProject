@echo off
cd /d "%~dp0"
if not exist ".env" (echo Copy .env.example to .env and configure your database first. & pause & exit /b 1)
if not exist ".venv\Scripts\python.exe" (echo Install the Python environment as described in README.md first. & pause & exit /b 1)
if not exist "frontend\dist\index.html" (
 call build_frontend.bat || exit /b 1
)
".venv\Scripts\python.exe" -m server.run_local --port 8001
if errorlevel 1 pause
