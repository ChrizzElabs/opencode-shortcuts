param(
    [string]$DestinationRoot = (Join-Path $env:USERPROFILE '.config\opencode\plugins'),
    [switch]$Activate
)

$ErrorActionPreference = 'Stop'
$name = 'opencode-shortcuts'
$source = $PSScriptRoot
$manifest = Get-Content -LiteralPath (Join-Path $source 'package-files.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($manifest.schema -ne 1 -or $manifest.plugin -ne $name -or $manifest.files.Count -ne 3) { throw 'Ungueltiges Paketmanifest.' }
$expected = @('package.json', 'dist/gui-experimental.cjs', 'LICENSE')
foreach ($entry in $manifest.files) {
    if ($entry.path -notin $expected) { throw 'Unerwarteter Paketpfad.' }
    if ((Get-FileHash -LiteralPath (Join-Path $source $entry.path) -Algorithm SHA256).Hash -ne $entry.sha256) { throw "Paketdatei veraendert: $($entry.path)" }
}
if (@($manifest.files.path | Select-Object -Unique).Count -ne 3) { throw 'Doppelte Paketpfade.' }
$destination = Join-Path $DestinationRoot $name
if (Test-Path -LiteralPath $destination) { throw 'Ziel existiert bereits. Keine automatische Ueberschreibung oder Reparatur.' }
if (!$Activate) {
    Write-Output "GEPRUEFT, NICHT INSTALLIERT: $destination"
    Write-Output 'Aktivierung erst ausdruecklich mit -Activate. OpenCode kann dabei Plugins automatisch neu laden.'
    return
}

# Explicit activation is required even for a fresh install: discovery is live.
# Stage OUTSIDE the watched plugin directory, then move the complete package in.
$root = [IO.Path]::GetFullPath($DestinationRoot).TrimEnd('\')
$parent = Split-Path -Parent $root
if (!(Test-Path -LiteralPath $parent -PathType Container)) { New-Item -ItemType Directory -Path $parent | Out-Null }
if (!(Test-Path -LiteralPath $root -PathType Container)) { New-Item -ItemType Directory -Path $root | Out-Null }
$lock = [IO.File]::Open((Join-Path $root '.opencode-shortcuts-install.lock'), [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
try {
    if (Test-Path -LiteralPath $destination) { throw 'Writerkonflikt: Ziel ist inzwischen vorhanden.' }
    $stage = Join-Path $parent ($name + '.stage-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path (Join-Path $stage 'dist') | Out-Null
    foreach ($entry in $manifest.files) {
        $from = Join-Path $source $entry.path
        $to = Join-Path $stage $entry.path
        Copy-Item -LiteralPath $from -Destination $to
        if ((Get-FileHash -LiteralPath $to -Algorithm SHA256).Hash -ne $entry.sha256) { throw 'Staging-Ruecklesefehler.' }
    }
    # No replacement; directory rename fails if someone else created the target.
    [IO.Directory]::Move($stage, $destination)
    foreach ($entry in $manifest.files) {
        if ((Get-FileHash -LiteralPath (Join-Path $destination $entry.path) -Algorithm SHA256).Hash -ne $entry.sha256) { throw 'Installations-Ruecklesefehler.' }
    }
    Write-Output "DATEIEN INSTALLIERT UND HASHGEPRUEFT: $destination"
    Write-Output 'Nativer Ladezustand und sichtbare Bedienung muessen separat geprueft werden.'
} finally {
    $lock.Dispose()
}
