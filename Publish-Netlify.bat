@echo off
setlocal
cd /d "%~dp0"
title EcoSort - Publish to Netlify
echo This publishes the EcoSort website and its account API on your Netlify account.
echo Only the web assets and function bundle are deployed. Existing accounts stay on their current host.
echo Check your Netlify plan and usage before publishing.
node -e "const [m,n]=process.versions.node.split('.').map(Number);process.exit(m>22||(m===22&&n>=12)?0:1)" >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 22.12 or later from https://nodejs.org/ and try again.
  goto failed
)
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed
call npm run build
if errorlevel 1 goto failed
call npm test
if errorlevel 1 goto failed
call npx --yes netlify-cli@27.33.0 login
if errorlevel 1 goto failed
if exist ".netlify\state.json" (
  echo This folder has already been linked. Check the project listed below before continuing.
  call npx --yes netlify-cli@27.33.0 status
  if errorlevel 1 goto failed
) else (
  echo When prompted, create a new project for EcoSort and choose an available name.
)
choice /C YN /N /M "Publish EcoSort to Netlify now? [Y/N] "
if errorlevel 2 exit /b 0
call npx --yes netlify-cli@27.33.0 deploy --prod --no-build --dir docs --functions netlify/functions --open
if errorlevel 1 goto failed
echo Save the production URL shown above. Test sign-in and a photo before sharing it.
pause
exit /b 0
:failed
echo Publishing stopped. Read the message above and see guide\NETLIFY.md.
pause
exit /b 1
