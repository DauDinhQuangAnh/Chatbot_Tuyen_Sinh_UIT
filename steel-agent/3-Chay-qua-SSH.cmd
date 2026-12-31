@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"
set "NODE=node.exe"
if exist "runtime\node.exe" set "NODE=runtime\node.exe"
"%NODE%" rog.js remote
if errorlevel 1 pause
