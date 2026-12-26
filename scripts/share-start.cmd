@echo off
setlocal
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -c "import sys; sys.exit(sys.version_info.major != 3)" >nul 2>nul
  if not errorlevel 1 (
    py -3 -X utf8 "%~dp0scripts\share-setup.py"
    if errorlevel 1 goto failed
    exit /b 0
  )
)
where python >nul 2>nul
if not errorlevel 1 (
  python -c "import sys; sys.exit(sys.version_info.major != 3)" >nul 2>nul
  if not errorlevel 1 (
    python -X utf8 "%~dp0scripts\share-setup.py"
    if errorlevel 1 goto failed
    exit /b 0
  )
)
echo Bitte Python ab 3.9 mit pip von python.org installieren
echo und beim Installieren Python zum PATH hinzufuegen. Danach erneut starten.
:failed
echo.
echo Kadercheck konnte nicht starten. Bitte die Meldung oben pruefen.
pause
exit /b 1
