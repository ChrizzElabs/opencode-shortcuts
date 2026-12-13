#ifndef Release
  #error Release version is required
#endif

[Setup]
AppId={{A16ED060-6206-4D96-96A7-999BB4FB3247}
AppName=OpenCode Extension - Quick Instructions
AppVersion={#Release}
AppPublisher=ChrizzElabs
VersionInfoVersion={#Release}.0
SetupArchitecture=x64
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
PrivilegesRequired=lowest
DefaultDirName={code:DefaultPath}
UsePreviousAppDir=no
UsePreviousLanguage=no
CreateUninstallRegKey=no
DisableProgramGroupPage=yes
CloseApplications=no
RestartApplications=no
SetupMutex=ChrizzElabsQuickInstructionsSetup
SetupIconFile=quick-instructions.ico
UninstallDisplayIcon={app}\quick-instructions.ico
LanguageDetectionMethod=uilanguage
ShowLanguageDialog=yes
WizardStyle=modern
LicenseFile=..\LICENSE
OutputDir=..
OutputBaseFilename=Quick-Instructions-Setup-{#Release}-x64
Compression=lzma2
SolidCompression=yes

[Languages]
Name: english; MessagesFile: compiler:Default.isl
Name: german; MessagesFile: compiler:Languages\German.isl

[CustomMessages]
english.UnknownPackage=The destination contains a package that this setup cannot safely replace. Choose the Quick Instructions plugin directory or remove the other installation first.
german.UnknownPackage=Das Ziel enthält ein Paket, das dieses Setup nicht sicher ersetzen kann. Wähle den Quick-Instructions-Pluginordner oder entferne zuerst die andere Installation.

[Files]
Source: "..\package.json"; DestDir: "{app}"; Flags: ignoreversion sortfilesbyextension
Source: "..\dist\gui-experimental.cjs"; DestDir: "{app}\dist"; Flags: ignoreversion
Source: "..\LICENSE"; DestDir: "{app}"; Flags: ignoreversion
Source: "quick-instructions.ico"; DestDir: "{app}"; Flags: ignoreversion

[UninstallDelete]
Type: dirifempty; Name: "{app}\dist"
Type: dirifempty; Name: "{app}"

[Code]
function DefaultPath(Param: String): String;
begin
  Result := AddBackslash(GetEnv('USERPROFILE')) + '.config\opencode\plugins\opencode-shortcuts';
end;

function SameHash(FileName, Expected: String): Boolean;
begin
  Result := FileExists(FileName) and (CompareText(GetSHA256OfFile(FileName), Expected) = 0);
end;

function HasPackage(Dir, Manifest, Bundle, License: String): Boolean;
begin
  Result := SameHash(Dir + 'package.json', Manifest)
    and SameHash(Dir + 'dist\gui-experimental.cjs', Bundle)
    and SameHash(Dir + 'LICENSE', License);
end;

function PrepareToInstall(var NeedsRestart: Boolean): String;
var
  Dir: String;
begin
  Dir := AddBackslash(ExpandConstant('{app}'));
  Result := '';
  if not DirExists(Dir) then
    Exit;
  if HasPackage(Dir, '{#PackageSHA}', '{#BundleSHA}', '{#LicenseSHA}') then
    Exit;
  if HasPackage(Dir,
      'bd49ec0578fc292bc26c7b5d2f2c360511c5fb1f7ed2d0805dfc6f84f850d447',
      '2ffa4603d59a0dd67fd872c8173babfbfaa33fb4a5b1dfea1becb88856157b6a',
      'dc20419302c63f80ec30fb061c1725d39b8fcdfa446365413a62f70fd0c2ade8')
      and not FileExists(Dir + 'quick-instructions.ico') then
    Exit;
  if HasPackage(Dir,
      '95837f6e61d90f062014e49b6c44e81e090b6d282d6dad4a711a685e8f2737bd',
      '2330f19b5ba5b2242cfc587f4881837049e39cd13502cced8d3fb74ec7d93340',
      'dc20419302c63f80ec30fb061c1725d39b8fcdfa446365413a62f70fd0c2ade8') then
    Exit;
  Result := CustomMessage('UnknownPackage');
end;
