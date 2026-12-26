@echo off
setlocal
cd /d "%~dp0"
title EcoSort - AI-Based Waste Classification
if not exist "app.py" goto missing
if not exist "requirements.txt" goto missing
if exist ".venv\Scripts\python.exe" goto dependencies
echo Creating a private Python 3.12 environment for EcoSort...
py -3.12 -m venv .venv
if errorlevel 1 goto pythonerror
:dependencies
if exist ".venv\setup-eco4" goto tests
echo Installing packages for the first run. Internet is needed for this step.
".venv\Scripts\python.exe" -m pip install --disable-pip-version-check -r requirements.txt
if errorlevel 1 goto failed
echo ready>".venv\setup-eco4"
:tests
echo Checking the model and app. Please wait...
".venv\Scripts\python.exe" -m unittest -q
if errorlevel 1 goto failed
echo.
echo Tests passed. Leave this window open while using the app.
echo Open http://127.0.0.1:8001 if the browser does not open automatically.
echo Press Ctrl+C to stop.
".venv\Scripts\python.exe" app.py
if errorlevel 1 goto failed
exit /b 0
:missing
echo Extract the entire ZIP into a new folder before opening this file.
goto error
:pythonerror
echo This project uses Python 3.12. In VS Code check that py -3.12 --version works.
goto error
:failed
echo Setup or launch failed. Read the last message above and check README.md.
:error
pause
exit /b 1
