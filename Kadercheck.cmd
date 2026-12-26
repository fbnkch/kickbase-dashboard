@echo off
setlocal
title Kadercheck
pushd "%~dp0" || exit /b 1
if not exist community.flag echo community>community.flag
if not exist leagues.local.js echo window.LeagueData={"leagues":[],"actions":[]};>leagues.local.js
echo Kadercheck aktualisiert Marktwerte, Ausfaelle, Spielplan und News ...
python.exe -X utf8 scripts\daily.py --launch
if errorlevel 1 (
  echo Einige Daten konnten nicht aktualisiert werden. Details stehen im Datencheck.
  timeout /t 3 /nobreak >nul
)
if /i "%~1"=="--check" (
  node.exe scripts\league-browser.cjs --check
  exit /b
)
echo Kadercheck liest deine Ligen bei Kickbase ...
node.exe scripts\league-browser.cjs
if errorlevel 1 (
  echo Abgleich unvollstaendig. Bitte die Ligastaende im Datencheck beachten.
  timeout /t 4 /nobreak >nul
)
start "" "%~dp0index.html"
popd
endlocal
