@echo off
setlocal
cd /d "%~dp0"
if exist "runtime\node.exe" (
  "runtime\node.exe" server.js
  if errorlevel 1 pause
  exit /b
)
where.exe node.exe >nul 2>nul
if errorlevel 1 (
  echo Please install Node.js 20.18 first.
  pause
  exit /b 1
)
if not exist "node_modules\better-sqlite3\build\Release\better_sqlite3.node" (
  call npm.cmd ci
  if errorlevel 1 (
    pause
    exit /b 1
  )
)
echo Open the local URL displayed below. Press Ctrl+C to stop.
node server.js
if errorlevel 1 pause
