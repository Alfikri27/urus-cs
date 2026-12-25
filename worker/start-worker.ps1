$ErrorActionPreference = "Stop"
$WorkerDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $WorkerDir

if (-not $env:PORT) {
  $env:PORT = "3892"
}

Write-Host "[Urus CS Worker] Menjalankan server di port $env:PORT ..." -ForegroundColor Yellow
node server.mjs
