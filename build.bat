@echo off
setlocal
rem Usage: build.bat [vault folder]
rem   Builds the plugin into dist\inbooks (+ dist\inbooks.zip).
rem   With a vault folder, also installs to <vault>\.obsidian\plugins\inbooks
cd /d "%~dp0"

where npm >nul 2>nul || (echo [ERROR] Node.js/npm not found. Install from https://nodejs.org & exit /b 1)

if not exist node_modules (
  echo Installing dependencies...
  call npm install || exit /b 1
)

echo Running tests...
call npm test || exit /b 1

echo Building...
call npm run build || exit /b 1

if exist dist rmdir /s /q dist
mkdir dist\inbooks
copy /y main.js dist\inbooks\ >nul
copy /y manifest.json dist\inbooks\ >nul
copy /y styles.css dist\inbooks\ >nul
powershell -NoProfile -Command "Compress-Archive -Path 'dist\inbooks' -DestinationPath 'dist\inbooks.zip' -Force" || exit /b 1
echo Packaged: %CD%\dist\inbooks  and  dist\inbooks.zip

if "%~1"=="" (
  echo.
  echo To install: copy dist\inbooks to ^<vault^>\.obsidian\plugins\  or run: build.bat "C:\path\to\vault"
  exit /b 0
)
if not exist "%~1\.obsidian" (echo [ERROR] Not an Obsidian vault: %~1 & exit /b 1)
set "DEST=%~1\.obsidian\plugins\inbooks"
if not exist "%DEST%" mkdir "%DEST%"
copy /y dist\inbooks\* "%DEST%\" >nul || exit /b 1
echo Installed to %DEST%
echo In Obsidian: Settings ^> Community plugins ^> reload, then enable "InBooks".
