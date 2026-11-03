@echo off
rem Double-click to run: API server (8001) + React dev server (5174), then open the browser.
rem Uses cmd windows, so the PowerShell "scripts are disabled" error does not apply.
cd /d "%~dp0"
if exist "%ProgramFiles%\nodejs\npm.cmd" set "PATH=%ProgramFiles%\nodejs;%PATH%"

if not exist ".venv\Scripts\python.exe" (echo [ERROR] Missing prepared Python environment. See setup instructions. & pause & exit /b 1)
where npm >nul 2>nul || (echo [ERROR] Node.js not found. Install the LTS version from https://nodejs.org and run this file again. & pause & exit /b 1)
if not exist ".env" (echo [ERROR] .env file is missing. Copy .env.example to .env and fill it in. & pause & exit /b 1)

if not exist ".venv\Scripts\python.exe" (
  echo [1/3] Creating Python virtual environment...
  python -m venv .venv || (pause & exit /b 1)
  ".venv\Scripts\python.exe" -m pip install -r server\requirements.txt || (pause & exit /b 1)
)

if not exist "frontend\node_modules" (
  echo [2/3] Installing frontend packages - first time only, takes about a minute...
  pushd frontend
  call npm install || (popd & pause & exit /b 1)
  popd
)

echo [3/3] Starting servers. Close the two new windows to stop.
start "API server :8001" cmd /k ".venv\Scripts\python.exe -m uvicorn server.app.main:app --reload --port 8001"
start "Frontend :5174" cmd /k "cd frontend && npm run dev"
timeout /t 6 /nobreak >nul
start "" http://localhost:5174
