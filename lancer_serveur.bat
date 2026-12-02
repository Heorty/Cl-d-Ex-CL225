@echo off
cd /d "%~dp0"

if exist "node_modules" (
  set "NODE_PATH=%~dp0node_modules"
) else (
  set "NODE_PATH=%USERPROFILE%\.cache\cle-dex-premier-vote\node_modules"
)

set "NODE_ENV=production"
if "%PORT%"=="" set "PORT=3000"

echo ==================================================
echo   Cle d'Ex 225 - Serveur local (Complet)
echo   URL : http://localhost:%PORT%
echo   Appuie sur Ctrl+C pour arreter le serveur.
echo ==================================================
echo.

start "" "http://localhost:%PORT%"
node dist\server.cjs

if errorlevel 1 (
  echo.
  echo [Erreur] Le serveur s'est arrete avec une erreur.
  pause
)
