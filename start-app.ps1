$ErrorActionPreference = "Stop"

$appDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $appDir

$envFile = Join-Path $appDir ".env"
if (Test-Path -LiteralPath $envFile) {
  Get-Content -LiteralPath $envFile | ForEach-Object {
    $line = $_.Trim()
    if (-not $line -or $line.StartsWith("#") -or -not $line.Contains("=")) {
      return
    }

    $name, $value = $line.Split("=", 2)
    [Environment]::SetEnvironmentVariable($name.Trim(), $value.Trim(), "Process")
  }
}

if (-not $env:PORT) {
  $env:PORT = "4173"
}
if (-not $env:HOST) {
  $env:HOST = "0.0.0.0"
}
if (-not $env:ALLOW_CLIENT_PROVIDER_CONFIG) {
  $env:ALLOW_CLIENT_PROVIDER_CONFIG = "true"
}
if (-not $env:TRANSLATE_RATE_LIMIT_PER_MINUTE) {
  $env:TRANSLATE_RATE_LIMIT_PER_MINUTE = "20"
}

Write-Host "Bilingual Agent Studio"
Write-Host "Open http://localhost:$env:PORT"
Write-Host "Close this window to stop the app."
node server.js
