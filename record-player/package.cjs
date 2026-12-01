'use strict';
/* Makes dist/Starry Record Player (portable folder) and dist/StarryRecordPlayer-Setup.exe from app/ and the Electron that npm installed. */
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process'), root = __dirname, out = path.join(root, 'dist'), dir = path.join(out, 'Starry Record Player'), VERSION = require('./app/package.json').version, NAME = 'Starry & Midnight Record Player';
(async () => {
  fs.mkdirSync(out, { recursive: true }); if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true }); fs.cpSync(path.dirname(require('electron')), dir, { recursive: true }); fs.rmSync(path.join(dir, 'resources', 'default_app.asar'), { force: true }); fs.cpSync(path.join(root, 'app'), path.join(dir, 'resources', 'app'), { recursive: true });
  for (const f of fs.readdirSync(path.join(dir, 'locales'))) if (!/^en-(US|GB)\.pak$/.test(f)) fs.rmSync(path.join(dir, 'locales', f));
  const R = await import('resedit').then(m => m.default || m), exe = R.NtExecutable.from(fs.readFileSync(path.join(dir, 'electron.exe'))), res = R.NtExecutableResource.from(exe), icon = R.Data.IconFile.from(fs.readFileSync(path.join(root, 'icon.ico')));
  R.Resource.IconGroupEntry.replaceIconsForResource(res.entries, R.Resource.IconGroupEntry.fromEntries(res.entries)[0].id, 1033, icon.icons.map(i => i.data)); const v = R.Resource.VersionInfo.fromEntries(res.entries)[0], n = VERSION.split('.').map(Number); v.setFileVersion(n[0], n[1], n[2], 0, 1033); v.setProductVersion(n[0], n[1], n[2], 0, 1033); v.setStringValues({ lang: 1033, codepage: 1200 }, { ProductName: NAME, FileDescription: NAME, CompanyName: 'Starry & Midnight', LegalCopyright: 'Starry & Midnight', OriginalFilename: 'StarryRecordPlayer.exe', InternalName: 'StarryRecordPlayer' }); v.outputToResourceEntries(res.entries); res.outputResource(exe); fs.writeFileSync(path.join(dir, 'StarryRecordPlayer.exe'), Buffer.from(exe.generate())); fs.rmSync(path.join(dir, 'electron.exe'));
  const nsi = path.join(out, 'setup.nsi'); fs.writeFileSync(nsi, `Unicode true
!include "MUI2.nsh"
!define UN "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\StarryRecordPlayer"
Name "Starry && Midnight Record Player"
OutFile "StarryRecordPlayer-Setup.exe"
InstallDir "$LOCALAPPDATA\\Programs\\Starry Record Player"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "Starry && Midnight"
!define MUI_ICON "..\\icon.ico"
!define MUI_UNICON "..\\icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\\StarryRecordPlayer.exe"
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"
Section
  SetOutPath "$INSTDIR"
  File /r "Starry Record Player\\*.*"
  WriteUninstaller "$INSTDIR\\Uninstall.exe"
  CreateDirectory "$SMPROGRAMS\\Starry and Midnight"
  CreateShortcut "$SMPROGRAMS\\Starry and Midnight\\Record Player.lnk" "$INSTDIR\\StarryRecordPlayer.exe"
  CreateShortcut "$DESKTOP\\Starry Record Player.lnk" "$INSTDIR\\StarryRecordPlayer.exe"
  WriteRegStr HKCU "\${UN}" "DisplayName" "${NAME}"
  WriteRegStr HKCU "\${UN}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "\${UN}" "Publisher" "Starry & Midnight"
  WriteRegStr HKCU "\${UN}" "DisplayIcon" "$INSTDIR\\StarryRecordPlayer.exe"
  WriteRegStr HKCU "\${UN}" "UninstallString" '"$INSTDIR\\Uninstall.exe"'
  WriteRegDWORD HKCU "\${UN}" "NoModify" 1
  WriteRegDWORD HKCU "\${UN}" "NoRepair" 1
SectionEnd
Section "Uninstall"
  Delete "$SMPROGRAMS\\Starry and Midnight\\Record Player.lnk"
  RMDir "$SMPROGRAMS\\Starry and Midnight"
  Delete "$DESKTOP\\Starry Record Player.lnk"
  RMDir /r "$INSTDIR\\resources"
  RMDir /r "$INSTDIR\\locales"
  Delete "$INSTDIR\\*.*"
  RMDir "$INSTDIR"
  DeleteRegKey HKCU "\${UN}"
SectionEnd
`); execFileSync(process.env.MAKENSIS || 'C:/Program Files (x86)/NSIS/makensis.exe', ['/V2', nsi], { stdio: 'inherit' }); for (const f of ['StarryRecordPlayer-Setup.exe']) console.log(f, Math.round(fs.statSync(path.join(out, f)).size / 1e6) + ' MB');
})().catch(e => { console.error(e); process.exit(1); });
