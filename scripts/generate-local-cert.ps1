$ErrorActionPreference = 'Stop'
$certDir = Join-Path $PSScriptRoot '..\certs'
New-Item -ItemType Directory -Force -Path $certDir | Out-Null
openssl req -x509 -nodes -days 365 -newkey rsa:2048 `
  -keyout (Join-Path $certDir 'localhost.key') `
  -out (Join-Path $certDir 'localhost.crt') `
  -subj '/CN=localhost'
Write-Host "Certificado local criado em $certDir"
