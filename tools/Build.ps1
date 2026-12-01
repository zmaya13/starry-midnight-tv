param(
  [Parameter(Mandatory=$true)][string]$CertificateProfile,
  [string]$SdkRoot = 'C:\tizen-studio'
)
$ErrorActionPreference = 'Stop'
$tvRoot = Split-Path -Parent $PSScriptRoot
$tvCli = Join-Path $SdkRoot 'tools\ide\bin\tizen.bat'
if (-not (Test-Path -LiteralPath $tvCli)) { throw 'Install Tizen Studio, the Samsung TV extension and Samsung Certificate Extension first. See README.md.' }
& $tvCli build-web -- (Join-Path $tvRoot 'app')
if ($LASTEXITCODE -ne 0) { throw 'The Tizen app build failed.' }
& $tvCli package -t wgt -s $CertificateProfile -- (Join-Path $tvRoot 'app\.buildResult')
if ($LASTEXITCODE -ne 0) { throw 'Signing failed. Check your Samsung certificate profile and the TV DUID.' }
$tvDist = Join-Path $tvRoot 'dist'
New-Item -ItemType Directory -Path $tvDist -Force | Out-Null
$tvWidget = Get-ChildItem -LiteralPath (Join-Path $tvRoot 'app\.buildResult') -Filter '*.wgt' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $tvWidget) { throw 'No signed widget was created.' }
Copy-Item -LiteralPath $tvWidget.FullName -Destination (Join-Path $tvDist 'StarryTV.wgt')
Write-Output "Signed app: $tvDist\StarryTV.wgt"
