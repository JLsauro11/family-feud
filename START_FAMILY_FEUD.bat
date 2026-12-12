@echo off
setlocal
cd /d "%~dp0"
title RS8 Family Feud - OFFLINE
set "PHP_EXE="
if exist "%~dp0runtime\php\php.exe" set "PHP_EXE=%~dp0runtime\php\php.exe"
if not defined PHP_EXE if exist "C:\xampp\php\php.exe" set "PHP_EXE=C:\xampp\php\php.exe"
if not defined PHP_EXE for /f "delims=" %%I in ('where php.exe 2^>nul') do if not defined PHP_EXE set "PHP_EXE=%%I"
if not defined PHP_EXE (
  echo PHP 8.1 or newer was not found.
  echo Run PREPARE_PHP_ONCE.bat while internet is available, then start again.
  pause
  exit /b 1
)
for %%I in ("%PHP_EXE%") do set "PHP_DIR=%%~dpI"
set PHP_ARGS=-n -d "extension_dir=%PHP_DIR%ext" -d extension=pdo_sqlite -d extension=fileinfo -d upload_max_filesize=6M -d post_max_size=8M -d memory_limit=128M
"%PHP_EXE%" %PHP_ARGS% runtime_check.php >nul 2>nul
if errorlevel 1 (
  echo PHP is missing SQLite or fileinfo support. Use PREPARE_PHP_ONCE.bat.
  pause
  exit /b 1
)
if not exist data mkdir data
powershell -NoProfile -Command "$p = Get-NetTCPConnection -LocalPort 8099 -State Listen -ErrorAction SilentlyContinue; if ($p) { exit 1 }"
if errorlevel 1 (
  echo Port 8099 is already occupied. Close the other server and try again.
  pause
  exit /b 1
)
echo.
echo RS8 FAMILY FEUD - OFFLINE
echo Open http://127.0.0.1:8099
echo Keep this window open during the game. Press Ctrl+C to stop.
start "" /b powershell -NoProfile -WindowStyle Hidden -Command "Start-Sleep -Seconds 2; Start-Process 'http://127.0.0.1:8099/'"
"%PHP_EXE%" %PHP_ARGS% -S 127.0.0.1:8099 router.php
pause
