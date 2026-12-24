@echo off
setlocal
chcp 65001 >nul
title Archa
cd /d "%~dp0"
set "PY=.python\python\python.exe"
set "T=x86_64-pc-windows-msvc"
set "S=2f672c11688b2da2978d8cdad544ae6b8260e015a913f0890b57855da0d7a69d"
set "U=https://github.com/astral-sh/python-build-standalone/releases/download/20261215/cpython-3.14.11%%2B20261215-%T%-install_only_stripped.tar.gz"
if exist "%PY%" goto data
echo Připravuji Archu, jen poprvé, asi 30 MB...
if not exist .python mkdir .python
curl.exe -fL --progress-bar -o .python\python.tar.gz "%U%"
if errorlevel 1 goto chybasit
certutil -hashfile .python\python.tar.gz SHA256 | findstr /i "%S%" >nul
if errorlevel 1 goto chybasoubor
tar.exe -xzf .python\python.tar.gz -C .python
if errorlevel 1 goto chybasoubor
del .python\python.tar.gz
:data
set "VOLBA="
set "SDILENI="
if /i "%~1"=="data" set "VOLBA=--volba"
if /i "%~1"=="telefony" set "SDILENI=--lan"
if defined ARCHA_SADA set "VOLBA=%ARCHA_SADA%"
"%PY%" -X utf8 -B nastroje\instalace.py %VOLBA%
if errorlevel 1 goto chybadata
if defined ARCHA_JEN_PRIPRAV exit /b 0
if defined SDILENI goto start
curl.exe -s -m 2 http://127.0.0.1:8765/api/stav | findstr /c:"\"archa\":2" >nul
if errorlevel 1 goto start
start "" http://127.0.0.1:8765/
exit /b 0
:start
"%PY%" -X utf8 -B obsah\portal\portal.py --otevri %SDILENI%
goto konec
:chybasit
echo Nejde stáhnout Python. Zkontrolujte internet a zkuste to znovu.
goto konec
:chybasoubor
del .python\python.tar.gz 2>nul
echo Stažený soubor je poškozený. Spusťte Archu znovu.
goto konec
:chybadata
echo Příprava dat neskončila. Spusťte Archu znovu, stahování naváže.
:konec
if not defined ARCHA_JEN_PRIPRAV pause
exit /b 1
