@echo off
setlocal
cd /d "%~dp0"
title Prepare portable PHP for RS8 Family Feud
if exist "runtime\php\php.exe" (
  echo Portable PHP already exists. Run START_FAMILY_FEUD.bat.
  pause
  exit /b 0
)
echo This one-time setup needs internet to download PHP from the official PHP site.
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0prepare_php.ps1"
if errorlevel 1 (
  echo Automatic setup did not finish. See READ_ME_FIRST.txt for manual setup.
  pause
  exit /b 1
)
echo Setup complete. You can disconnect the internet and run START_FAMILY_FEUD.bat.
pause
