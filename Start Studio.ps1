$ErrorActionPreference = 'Stop'
$studioRoot = $PSScriptRoot
if (-not (Test-Path (Join-Path $studioRoot 'node_modules\three'))) {
    Write-Host 'Installing Three.js dependencies...'
    Push-Location $studioRoot
    npm.cmd install
    Pop-Location
}
Start-Process -FilePath 'node' -ArgumentList ('"' + (Join-Path $studioRoot 'server.js') + '"') -WorkingDirectory $studioRoot -WindowStyle Hidden
Start-Sleep -Milliseconds 600
Start-Process 'http://127.0.0.1:8080'
