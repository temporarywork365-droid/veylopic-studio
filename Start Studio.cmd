@echo off
setlocal
pushd "%~dp0"
where node >nul 2>&1
if errorlevel 1 goto :node
node -e "process.exit(Number(process.versions.node.split('.')[0]) >= 24 ? 0 : 1)"
if errorlevel 1 goto :node
if not exist "node_modules\.bin\tsx.cmd" (
  call npm.cmd ci --no-fund --no-audit
  if errorlevel 1 goto :failed
)
call npm.cmd run setup
if errorlevel 1 goto :failed
call npm.cmd run build
if errorlevel 1 goto :failed
echo Open the address printed below. Keep this window open while using Studio.
call npm.cmd start
if errorlevel 1 goto :failed
popd
exit /b 0
:node
echo Install Node.js 24 or newer with npm from https://nodejs.org/ and try again.
goto :wait
:failed
echo Studio could not start. Check the error above.
:wait
pause
popd
exit /b 1
