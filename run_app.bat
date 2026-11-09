@echo off
rem Double-click this one file to run the app.
rem  - first time: creates .env and the Python environment
rem  - rebuilds the screen (React) automatically when its source changed
rem  - starts the server and opens http://localhost:8001
rem Without Oracle the server uses data\clean CSV. Press "browse without login" on the login screen.
cd /d "%~dp0"

where python >nul 2>nul || (echo [ERROR] Python not found. Install Python 3.10+ and check "Add to PATH". & pause & exit /b 1)

if not exist ".env" (copy ".env.example" ".env" >nul & echo [INFO] .env was created from .env.example. Without Oracle the app runs on CSV data - use "browse without login".)

if not exist ".venv\Scripts\python.exe" (
  echo [setup] Creating Python virtual environment - first time only...
  python -m venv .venv || (pause & exit /b 1)
  ".venv\Scripts\python.exe" -m pip install -r server\requirements.txt || (pause & exit /b 1)
)

".venv\Scripts\python.exe" -m server.needs_build
if errorlevel 1 (
  where npm >nul 2>nul
  if errorlevel 1 (
    if exist "frontend\dist\index.html" (
      echo [WARN] Node.js not found, so the screen was not rebuilt. Showing the previous build.
    ) else (
      echo [ERROR] Node.js not found. Install the LTS version from https://nodejs.org and run this file again.
      pause & exit /b 1
    )
  ) else (
    echo [build] Screen source changed - rebuilding. Takes about 10-60 seconds...
    call build_frontend.bat || exit /b 1
  )
)
cd /d "%~dp0"

".venv\Scripts\python.exe" -m server.run_local --port 8001
if errorlevel 1 pause
