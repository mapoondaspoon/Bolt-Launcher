@echo off
cd /d "%~dp0"
call npm install
call npm run dist
echo.
echo Done! Your Bolt .exe is in the "dist" folder.
pause
