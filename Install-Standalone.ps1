param(
    [string]$DestinationRoot = (Join-Path $env:USERPROFILE '.config\opencode\plugins'),
    [switch]$Activate,
    [ValidateSet('de', 'en')]
    [string]$Language = $(if ([Globalization.CultureInfo]::CurrentUICulture.TwoLetterISOLanguageName -eq 'de') { 'de' } else { 'en' })
)

$messages = if ($Language -eq 'de') {
    @{
        Manifest = 'Ungültiges Paketmanifest.'
        Path = 'Unerwarteter Paketpfad.'
        Modified = 'Paketdatei verändert: {0}'
        Duplicate = 'Doppelte Paketpfade.'
        Exists = 'Ziel existiert bereits. Keine automatische Überschreibung oder Reparatur.'
        Checked = 'Geprüft, nicht installiert: {0}'
        Activate = 'Zum Installieren erneut mit -Activate starten. OpenCode kann Plugins dabei automatisch neu laden.'
        Conflict = 'Ziel wurde inzwischen angelegt. Installation abgebrochen.'
        Stage = 'Prüfsumme der vorbereiteten Datei stimmt nicht überein.'
        Verify = 'Prüfsumme der installierten Datei stimmt nicht überein.'
        Installed = 'Dateien installiert und per Prüfsumme geprüft: {0}'
        FollowUp = 'Ob OpenCode das Plugin geladen hat und die Oberfläche funktioniert, bitte separat prüfen.'
    }
} else {
    @{
        Manifest = 'Invalid package manifest.'
        Path = 'Unexpected package path.'
        Modified = 'Package file was modified: {0}'
        Duplicate = 'Duplicate package paths.'
        Exists = 'The destination already exists. No automatic overwrite or repair.'
        Checked = 'Verified, not installed: {0}'
        Activate = 'To install, run again with -Activate. OpenCode may reload plugins automatically.'
        Conflict = 'The destination was created in the meantime. Installation stopped.'
        Stage = 'The staged file checksum does not match.'
        Verify = 'The installed file checksum does not match.'
        Installed = 'Files installed and verified by checksum: {0}'
        FollowUp = 'Check separately that OpenCode loaded the plugin and its interface works.'
    }
}

$ErrorActionPreference = 'Stop'
$name = 'opencode-shortcuts'
$source = $PSScriptRoot
$manifest = Get-Content -LiteralPath (Join-Path $source 'package-files.json') -Raw -Encoding UTF8 | ConvertFrom-Json
if ($manifest.schema -ne 1 -or $manifest.plugin -ne $name -or $manifest.files.Count -ne 3) { throw $messages.Manifest }
$expected = @('package.json', 'dist/gui-experimental.cjs', 'LICENSE')
foreach ($entry in $manifest.files) {
    if ($entry.path -notin $expected) { throw $messages.Path }
    if ((Get-FileHash -LiteralPath (Join-Path $source $entry.path) -Algorithm SHA256).Hash -ne $entry.sha256) { throw ($messages.Modified -f $entry.path) }
}
if (@($manifest.files.path | Select-Object -Unique).Count -ne 3) { throw $messages.Duplicate }
$root = [IO.Path]::GetFullPath($DestinationRoot).TrimEnd('\')
$destination = Join-Path $root $name
if (Test-Path -LiteralPath $destination) { throw $messages.Exists }
if (!$Activate) {
    Write-Output ($messages.Checked -f $destination)
    Write-Output $messages.Activate
    return
}

# Explicit activation is required even for a fresh install: discovery is live.
# Stage OUTSIDE the watched plugin directory, then move the complete package in.
$parent = Split-Path -Parent $root
if (!(Test-Path -LiteralPath $parent -PathType Container)) { New-Item -ItemType Directory -Path $parent | Out-Null }
if (!(Test-Path -LiteralPath $root -PathType Container)) { New-Item -ItemType Directory -Path $root | Out-Null }
$lock = [IO.File]::Open((Join-Path $root '.opencode-shortcuts-install.lock'), [IO.FileMode]::OpenOrCreate, [IO.FileAccess]::ReadWrite, [IO.FileShare]::None)
try {
    if (Test-Path -LiteralPath $destination) { throw $messages.Conflict }
    $stage = Join-Path $parent ($name + '.stage-' + [guid]::NewGuid().ToString('N'))
    New-Item -ItemType Directory -Path (Join-Path $stage 'dist') | Out-Null
    foreach ($entry in $manifest.files) {
        $from = Join-Path $source $entry.path
        $to = Join-Path $stage $entry.path
        Copy-Item -LiteralPath $from -Destination $to
        if ((Get-FileHash -LiteralPath $to -Algorithm SHA256).Hash -ne $entry.sha256) { throw $messages.Stage }
    }
    # No replacement; directory rename fails if someone else created the target.
    [IO.Directory]::Move($stage, $destination)
    foreach ($entry in $manifest.files) {
        if ((Get-FileHash -LiteralPath (Join-Path $destination $entry.path) -Algorithm SHA256).Hash -ne $entry.sha256) { throw $messages.Verify }
    }
    Write-Output ($messages.Installed -f $destination)
    Write-Output $messages.FollowUp
} finally {
    $lock.Dispose()
}
