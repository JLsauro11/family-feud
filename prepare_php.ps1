$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$root = Join-Path $PSScriptRoot 'runtime'
$target = Join-Path $root 'php'
if (Test-Path (Join-Path $target 'php.exe')) { exit 0 }
New-Item -ItemType Directory -Force -Path $root | Out-Null
$zip = Join-Path $root 'php-download.zip'
$stage = Join-Path $root 'php-staging'
# Read the official PHP Windows release listing and choose a current 8.4 x64 NTS build.
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$listing = Invoke-WebRequest -UseBasicParsing 'https://windows.php.net/download/'
$matches = [regex]::Matches($listing.Content, 'php-8\.4\.\d+-nts-Win32-vs17-x64\.zip', 'IgnoreCase')
$names = @($matches | ForEach-Object { $_.Value } | Sort-Object -Unique)
if ($names.Count -eq 0) { throw 'Cannot locate the official PHP 8.4 Windows x64 NTS ZIP. Download manually.' }
$name = $names | Sort-Object { [version]([regex]::Match($_,'8\.4\.\d+').Value) } -Descending | Select-Object -First 1
Invoke-WebRequest -UseBasicParsing ("https://windows.php.net/downloads/releases/" + $name) -OutFile $zip
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
Expand-Archive -LiteralPath $zip -DestinationPath $stage
$php = Join-Path $stage 'php.exe'
& $php -n -d "extension_dir=$stage\ext" -d extension=pdo_sqlite -d extension=fileinfo -r "exit(PHP_VERSION_ID >= 80100 && extension_loaded('pdo_sqlite') && extension_loaded('fileinfo') ? 0 : 1);"
if ($LASTEXITCODE -ne 0) { throw 'PHP or its extensions failed to load. Install the Microsoft Visual C++ 2015-2022 x64 Redistributable if required.' }
if (Test-Path $target) { throw 'runtime/php already exists; move the incomplete directory aside and retry.' }
Move-Item -LiteralPath $stage -Destination $target
Remove-Item -LiteralPath $zip
