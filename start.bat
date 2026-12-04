@echo off
setlocal
title RoomCraft 3D launcher
cd /d "%~dp0"

rem --- backend virtualenv + deps (first run only)
if not exist "backend\.venv\Scripts\python.exe" (
  echo Creating backend virtualenv...
  py -3.12 -m venv backend\.venv || py -3 -m venv backend\.venv || goto :error
  "backend\.venv\Scripts\python.exe" -m pip install -q -r backend\requirements.txt || goto :error
)

rem --- frontend deps (first run only)
if not exist "frontend\node_modules" (
  echo Installing frontend dependencies...
  pushd frontend
  call npm install --no-audit --no-fund || (popd & goto :error)
  popd
)

rem --- 1) API first (each server gets its own window; close the windows to stop them). Skipped if already running.
curl -s -o nul http://127.0.0.1:8000/api/health && (
  echo API already running on :8000
  goto :api_ready
)
start "RoomCraft API (:8000)" /D "%~dp0backend" cmd /k ""%~dp0backend\.venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload --reload-dir app"

rem --- the API needs several seconds to boot: wait until it answers BEFORE starting the frontend / opening the browser
echo Waiting for the API to start...
set /a tries=0
:wait_api
set /a tries+=1
curl -s -o nul http://127.0.0.1:8000/api/health && goto :api_ready
if %tries% geq 90 (
  echo.
  echo The API did not start within 90 seconds. Look at the "RoomCraft API" window for the error.
  pause
  exit /b 1
)
timeout /t 1 /nobreak >nul
goto :wait_api

:api_ready
rem --- 2) frontend (skipped if already running)
curl -s -o nul http://127.0.0.1:5173 && (
  echo Frontend already running on :5173
  goto :open
)
start "RoomCraft Frontend (:5173)" /D "%~dp0frontend" cmd /k "npm run dev -- --host 127.0.0.1"

echo Waiting for the frontend to start...
set /a tries=0
:wait_web
set /a tries+=1
curl -s -o nul http://127.0.0.1:5173 && goto :open
if %tries% geq 60 goto :open
timeout /t 1 /nobreak >nul
goto :wait_web

:open
start "" http://127.0.0.1:5173
echo RoomCraft 3D is running. Close the two server windows to stop it.
timeout /t 3 /nobreak >nul
exit /b 0

:error
echo.
echo Setup failed. See the messages above.
pause
exit /b 1
