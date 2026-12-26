<#
.SYNOPSIS
  Validates and packages the Cybersertex MV3 browser extension for Windows 32/64-bit.
.DESCRIPTION
  Produces a loadable unpacked folder (the extension itself) plus a ZIP archive and
  optional CRX package. Browser extensions are architecture-independent: the same
  ZIP/CRX works on 32-bit and 64-bit Windows in Chrome, Edge, Brave and Opera.
.PARAMETER BuildCrx
  Also build a .crx using an installed Chrome/Edge binary (requires --pack-extension).
.PARAMETER OpenExtensionsPage
  Open the browser's extensions management page after packaging.
#>
param(
  [switch]$BuildCrx,
  [switch]$OpenExtensionsPage
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem

$root = Split-Path -Parent $PSScriptRoot
$manifestPath = Join-Path $root 'manifest.json'
$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force -Path $dist | Out-Null

if (-not (Test-Path $manifestPath)) { throw "manifest.json not found at $manifestPath" }
$manifest = Get-Content -Raw -Path $manifestPath | ConvertFrom-Json
$version = $manifest.version
if ($manifest.manifest_version -ne 3) { throw 'Expected manifest_version 3' }

$required = @(
  'manifest.json',
  'background/service-worker.js',
  'content/scanner.js',
  'content/probe.js',
  'lib/rules.js',
  'lib/library-cves.js',
  'lib/xss-analyzer.js',
  'lib/sqli-analyzer.js',
  'lib/version-disclosure.js',
  'lib/engine.js',
  'lib/report.js',
  'popup/popup.html',
  'popup/popup.css',
  'popup/popup.js',
  'icons/icon16.png',
  'icons/icon32.png',
  'icons/icon48.png',
  'icons/icon128.png'
)
foreach ($f in $required) {
  if (-not (Test-Path (Join-Path $root $f))) { throw "Missing required file: $f" }
}

$zipName = "Cybersertex-Deep-VulnScanner-v$version-win32-win64.zip"
$zipPath = Join-Path $dist $zipName
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }

# ZIP contains a top-level folder so "Extract All" gives a ready-to-load directory.
$staging = Join-Path $dist "staging"
if (Test-Path $staging) { Remove-Item $staging -Recurse -Force }
New-Item -ItemType Directory -Force -Path (Join-Path $staging "Cybersertex-VulnScanner") | Out-Null
foreach ($item in Get-ChildItem -Path $root | Where-Object { $_.Name -notin @('dist') }) {
  Copy-Item -Path $item.FullName -Destination (Join-Path $staging "Cybersertex-VulnScanner") -Recurse -Force
}
[System.IO.Compression.ZipFile]::CreateFromDirectory(
  (Join-Path $staging "Cybersertex-VulnScanner"), $zipPath,
  [System.IO.Compression.CompressionLevel]::Optimal, $false)
Remove-Item $staging -Recurse -Force

$hash = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash
Write-Host "Extension folder : $root"
Write-Host "ZIP package      : $zipPath"
Write-Host "SHA256           : $hash"
Write-Host "Manifest version : $version (MV3)"
Write-Host "Platforms        : Windows 32-bit & 64-bit (architecture-independent extension)"

function New-DerLength([int]$len) {
  if ($len -lt 128) { return [byte[]]@([byte]$len) }
  $bytes = @()
  $n = $len
  while ($n -gt 0) { $bytes = @([byte]($n -band 0xFF)) + $bytes; $n = $n -shr 8 }
  return [byte[]](@([byte](0x80 -bor $bytes.Count)) + $bytes)
}
function New-DerInteger([byte[]]$value) {
  $v = $value
  while ($v.Length -gt 1 -and $v[0] -eq 0) { $v = $v[1..($v.Length - 1)] }
  if ($v[0] -band 0x80) { $v = [byte[]](@([byte]0) + $v) }
  return [byte[]](@([byte]0x02) + (New-DerLength $v.Length) + $v)
}
function New-DerSequence([byte[]]$content) {
  return [byte[]](@([byte]0x30) + (New-DerLength $content.Length) + $content)
}
function New-RsaPrivateKeyPem([string]$path) {
  $rsa = New-Object System.Security.Cryptography.RSACryptoServiceProvider(2048)
  try {
    $p = $rsa.ExportParameters($true)
    $parts = @([byte[]]@(0)) + @($p.Modulus, $p.Exponent, $p.D, $p.P, $p.Q, $p.DP, $p.DQ, $p.InverseQ)
    $pkcs1Body = [byte[]]@()
    foreach ($part in $parts) { $pkcs1Body += New-DerInteger $part }
    $pkcs1 = New-DerSequence $pkcs1Body

    # Wrap PKCS#1 in PKCS#8 PrivateKeyInfo (required by Chrome/Edge --pack-extension-key)
    $algId = [byte[]](0x30, 0x0D, 0x06, 0x09, 0x2A, 0x86, 0x48, 0x86, 0xF7, 0x0D, 0x01, 0x01, 0x01, 0x05, 0x00)
    $octets = [byte[]](@([byte]0x04) + (New-DerLength $pkcs1.Length) + $pkcs1)
    $pkcs8Body = [byte[]](@([byte]0x02, 0x01, 0x00) + $algId + $octets)
    $der = New-DerSequence $pkcs8Body

    $b64 = [Convert]::ToBase64String($der)
    $lines = ($b64 -split '(.{64})' | Where-Object { $_ })
    $pem = "-----BEGIN PRIVATE KEY-----`r`n" + ($lines -join "`r`n") + "`r`n-----END PRIVATE KEY-----`r`n"
    [System.IO.File]::WriteAllText($path, $pem, (New-Object System.Text.UTF8Encoding($false)))
  } finally { $rsa.Dispose() }
}

if ($BuildCrx) {
  $browsers = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
    "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
  )
  $browser = $browsers | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
  if (-not $browser) {
    Write-Warning 'No Chrome/Edge executable found; skipped CRX build. ZIP is still ready.'
  } else {
    # Edge/Chrome refuses to pack if ANY .pem exists inside the extension folder,
    # so the signing key is kept outside it under %LOCALAPPDATA%.
    $keyDir = Join-Path $env:LOCALAPPDATA 'Cybersertex\VulnScanner'
    New-Item -ItemType Directory -Force -Path $keyDir | Out-Null
    $keyPath = Join-Path $keyDir "Cybersertex-Deep-VulnScanner.pem"
    $crxPath = Join-Path $dist "Cybersertex-Deep-VulnScanner-v$version.crx"
    $sideCrx = [System.IO.Path]::ChangeExtension($root, '.crx')
    if (-not (Test-Path $keyPath)) { New-RsaPrivateKeyPem $keyPath }
    if (Test-Path $crxPath) { Remove-Item $crxPath -Force }
    if (Test-Path $sideCrx) { Remove-Item $sideCrx -Force }
    & $browser "--pack-extension=$root" "--pack-extension-key=$keyPath" 2>$null
    for ($i = 0; $i -lt 20 -and -not (Test-Path $sideCrx); $i++) { Start-Sleep -Milliseconds 250 }
    if (Test-Path $sideCrx) { Move-Item $sideCrx $crxPath -Force }
    if (Test-Path $crxPath) {
      $crxHash = (Get-FileHash -Path $crxPath -Algorithm SHA256).Hash
      Write-Host "CRX package      : $crxPath"
      Write-Host "CRX SHA256       : $crxHash"
      Write-Host "Private key      : $keyPath (keep this safe; needed for updates)"
    } else {
      Write-Warning "CRX build did not produce $crxPath. Check that $browser supports --pack-extension."
    }
  }
}

if ($OpenExtensionsPage) {
  $edge = "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
  if (Test-Path $edge) { Start-Process $edge 'edge://extensions' }
  else { Start-Process 'chrome://extensions' }
}
