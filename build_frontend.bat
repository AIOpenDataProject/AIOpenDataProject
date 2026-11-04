@echo off
cd /d "%~dp0frontend"
if not exist "node_modules" (
 call npm.cmd ci || (pause & exit /b 1)
)
call npm.cmd run build
if errorlevel 1 (pause & exit /b 1)
