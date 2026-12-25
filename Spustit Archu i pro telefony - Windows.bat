@if not exist "%~dp0spustit.bat" (echo Archa je jeste zabalena. Zavrete toto okno, kliknete na stazeny soubor archa.zip pravym tlacitkem a zvolte Extrahovat vse. & pause & exit /b 1)
@call "%~dp0spustit.bat" telefony
