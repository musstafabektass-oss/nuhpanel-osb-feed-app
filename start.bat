@echo off
setlocal

rem Daima bu dosyanin bulundugu klasore gec
cd /d "%~dp0"

title NUHPANEL - OSB Akisi - Starter
echo.
echo [i] Baslatiliyor...

rem --- TAZELIK AYARLARI ---
set NEWS_WINDOW=12h
set MAX_AGE_HOURS=24
set DROP_NO_DATE=1

rem --- PORT ---
if "%PORT%"=="" set PORT=5173

rem --- NODE / NPM KONTROL ---
where node >NUL 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo [!] Node.js bulunamadi. LTS surumunu kurmaniz gerekiyor.
  start "" https://nodejs.org/en
  pause
  exit /b 1
)

where npm >NUL 2>&1
if %ERRORLEVEL% NEQ 0 (
  echo [!] npm bulunamadi. Node.js kurulumunu tamamlayip bilgisayari yeniden baslatin.
  pause
  exit /b 1
)

rem --- BAGIMLILIKLAR ---
if not exist node_modules (
  echo [i] npm install calisiyor...
  call npm install --silent
  if %ERRORLEVEL% NEQ 0 (
    echo [x] npm install hata verdi. Internet/proxy ayarlarinizi kontrol edin.
    pause
    exit /b 1
  )
) else (
  echo [i] node_modules bulundu. (npm install atlandi)
)

rem --- SUNUCUYU AC ---
echo [i] Sunucu baslatiliyor...
start "" http://localhost:%PORT%
node server\index.js

echo.
echo [x] Sunucu kapandi veya hata olustu. Son satirlari kontrol edin.
pause
