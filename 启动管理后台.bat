@echo off
setlocal
pushd "%~dp0" || exit /b 1
where node.exe >nul 2>&1 && goto have_node
set "FOLIO_NODE_DIR=%LOCALAPPDATA%\Programs\field-notes-node\node-v24.22.3-win-x64"
if not exist "%FOLIO_NODE_DIR%\node.exe" (
  echo Install Node.js 24 LTS and run npm ci in the project folder.
  goto failed
)
set "PATH=%FOLIO_NODE_DIR%;%PATH%"
:have_node
if not exist "node_modules\@folio\admin\package.json" (
  echo Dependencies are missing. Run npm ci in the project folder first.
  goto failed
)
echo Open http://127.0.0.1:4311/ after startup. Press Ctrl+C to stop.
node "scripts\dev-admin.mjs"
if errorlevel 1 goto failed
popd
exit /b 0
:failed
pause
popd
exit /b 1
