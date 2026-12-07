@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

echo ==================================================
echo   Khareetat Misr - Interactive Egypt Map Game
echo ==================================================

where node >nul 2>&1
if errorlevel 1 (
  echo [ERROR] Node.js is not installed or not in PATH.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/3] Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo [ERROR] npm install failed.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo [2/3] Building production offline bundle ^(dist/^)...
  call npm run build
  if errorlevel 1 (
    echo [ERROR] Production build failed.
    pause
    exit /b 1
  )
) else (
  echo [2/3] Using existing dist/ build. ^(Run "npm run build" to rebuild after changes.^)
)

echo [3/3] Starting local offline-capable server on port 4173...
echo.
echo   - Open on this PC (full PWA offline support): http://localhost:4173/
echo   - Tablets/phones on same Wi-Fi: use the Network URL shown below.
echo   - Keep this window open while playing; press Ctrl+C to stop.
echo.

start /b "" cmd /c "timeout /t 2 /nobreak >nul && start http://localhost:4173/"
call npx vite preview --host --port 4173
endlocal
