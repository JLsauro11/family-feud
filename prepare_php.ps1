$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$root = Join-Path $PSScriptRoot 'runtime'
$target = Join-Path $root 'php'
if (Test-Path (Join-Path $target 'php.exe')) { exit 0 }
New-Item -ItemType Directory -Force -Path $root | Out-Null
$zip = Join-Path $root 'php-download.zip'
$stage = Join-Path $root 'php-staging'
# Official PHP 8.4.28 Windows x64 NTS distribution and published SHA256.
# The old windows.php.net page now redirects to php.net; use the new download host.
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$name = 'php-8.4.28-nts-Win32-vs17-x64.zip'
$sha256 = 'c1f9280588b7b6ad7b518969022f0b0175f106fab9d0639ad0e4ce7cd47ac1ed'
$urls = @(
    "https://downloads.php.net/~windows/releases/$name",
    "https://downloads.php.net/~windows/releases/archives/$name"
)
$ready = $false
if (Test-Path $zip) {
    $ready = (Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash -eq $sha256
}
if (-not $ready) {
    foreach ($url in $urls) {
        try {
            Write-Host "Downloading PHP from $url"
            $ProgressPreference = 'SilentlyContinue'
            Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip
            if ((Get-FileHash -Algorithm SHA256 -LiteralPath $zip).Hash -ne $sha256) {
                throw 'Downloaded file failed the official SHA256 verification.'
            }
            $ready = $true
            break
        } catch {
            Write-Warning $_.Exception.Message
            if (Test-Path $zip) { Remove-Item -LiteralPath $zip -Force }
        }
    }
}
if (-not $ready) {
    throw 'PHP download failed. Open https://www.php.net/downloads.php?os=windows&osvariant=windows-downloads&version=8.4 and download VS17 x64 Non Thread Safe ZIP, then extract into runtime/php.'
}
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
Expand-Archive -LiteralPath $zip -DestinationPath $stage
$php = Join-Path $stage 'php.exe'
& $php -n -d "extension_dir=$stage\ext" -d extension=pdo_sqlite -d extension=fileinfo (Join-Path $PSScriptRoot 'runtime_check.php')
if ($LASTEXITCODE -ne 0) { throw 'PHP or its extensions failed to load. Install the Microsoft Visual C++ 2015-2022 x64 Redistributable if required.' }
if (Test-Path $target) { throw 'runtime/php already exists; move the incomplete directory aside and retry.' }
Move-Item -LiteralPath $stage -Destination $target
Remove-Item -LiteralPath $zip
Write-Host 'Portable PHP is ready. No internet is needed during the game.'
