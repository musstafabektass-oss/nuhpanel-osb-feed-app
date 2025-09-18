Write-Host "`n=== NUHPANEL | OSB & CED Erken Uyari Akisi ===`n"

# FRESHNESS (tazelik) AYARLARI
$env:NEWS_WINDOW  = "12h"   # 1h, 12h, 1d, 7d, 30d ...
$env:MAX_AGE_HOURS = "24"   # Maks. yas (saat)
$env:DROP_NO_DATE  = "1"    # 1: tarihsizleri at, 0: tut

$env:PORT = "5173"

# Node kontrol
$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
  Write-Host "Node.js bulunamadi. Winget ile kurulum deneniyor..."
  winget install OpenJS.NodeJS.LTS -e --silent
  if ($LASTEXITCODE -ne 0) {
    Write-Host "`nWinget ile kurulum basarisiz. https://nodejs.org LTS surumunu kurup tekrar deneyin."
    Pause
    exit 1
  }
}

# npm kontrol
$npm = Get-Command npm -ErrorAction SilentlyContinue
if (-not $npm) {
  Write-Host "npm bulunamadi. Sistemi yeniden baslatip tekrar calistirin."
  Pause
  exit 1
}

Write-Host "Bagimliliklar yukleniyor (npm install)..."
npm install --silent
if ($LASTEXITCODE -ne 0) {
  Write-Host "npm install hata verdi. Internet/proxy ayarlarini kontrol edin."
  Pause
  exit 1
}

Start-Process "http://localhost:$($env:PORT)"
node server/index.js
Pause
