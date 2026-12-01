param(
  [Parameter(Mandatory=$true)][System.Net.IPAddress]$TvIP,
  [string]$SdkRoot = 'C:\tizen-studio'
)
$ErrorActionPreference = 'Stop'
$tvRoot = Split-Path -Parent $PSScriptRoot
$tvCli = Join-Path $SdkRoot 'tools\ide\bin\tizen.bat'
$tvSdb = Join-Path $SdkRoot 'tools\sdb.exe'
$tvWidget = Join-Path $tvRoot 'dist\StarryTV.wgt'
if (-not (Test-Path -LiteralPath $tvWidget)) { throw 'Build the signed StarryTV.wgt first using Build.ps1 and your Samsung certificate profile.' }
if (-not (Test-Path -LiteralPath $tvSdb) -or -not (Test-Path -LiteralPath $tvCli)) { throw 'Tizen Studio tools are missing.' }
& $tvSdb connect "$($TvIP.IPAddressToString):26101"
if ($LASTEXITCODE -ne 0) { throw 'Could not connect. Check Developer Mode, host PC IP and home-network access.' }
$tvSerial = "$($TvIP.IPAddressToString):26101"
& $tvCli install -s $tvSerial --name 'StarryTV.wgt' -- (Join-Path $tvRoot 'dist')
if ($LASTEXITCODE -ne 0) { throw 'Installation failed. Check the TV DUID in your certificate and Permit to install applications in Device Manager.' }
& $tvCli run -s $tvSerial -p 'StarryOpn1.StarryTV'
if ($LASTEXITCODE -ne 0) { throw 'The app installed but did not launch. Open Starry & Midnight from the TV Apps screen.' }
