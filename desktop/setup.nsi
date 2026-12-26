Unicode true
RequestExecutionLevel user
!include "MUI2.nsh"
!include "x64.nsh"
!define MUI_ICON "..\.desktop-build\payload\Kadercheck.ico"
!define MUI_UNICON "..\.desktop-build\payload\Kadercheck.ico"
Name "Kadercheck Desktop"
Caption "Kadercheck Desktop"
OutFile "..\dist\Kadercheck-Setup.exe"
InstallDir "$LOCALAPPDATA\Programs\Kadercheck"
SetCompressor /SOLID lzma
SetCompressorDictSize 16
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "Kadercheck Desktop"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "FileDescription" "Kadercheck für Windows installieren"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Kadercheck"
!define MUI_WELCOMEPAGE_TITLE "Kadercheck installieren"
!define MUI_WELCOMEPAGE_TEXT "Kadercheck wird für dein Windows-Konto installiert. Python und Node.js sind enthalten.$\r$\n$\r$\nBeim ersten Start öffnet sich ein eigenes Fenster für die Anmeldung bei Kickbase. Ohne Anmeldung kannst du die öffentlichen Daten nutzen.$\r$\n$\r$\nSchließe Kadercheck vor einem Update."
!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_INSTFILES
!define MUI_FINISHPAGE_RUN "$INSTDIR\Kadercheck.exe"
!define MUI_FINISHPAGE_RUN_TEXT "Kadercheck öffnen"
!define MUI_FINISHPAGE_TITLE "Kadercheck ist bereit"
!define MUI_FINISHPAGE_TEXT "Die App findest du auf dem Desktop und im Startmenü."
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "German"

!macro CheckClosed
  System::Call 'kernel32::OpenMutexW(i 0x100000, i 0, w "Local\KadercheckDesktop") p.r0'
  StrCmp $0 0 closed
    System::Call 'kernel32::CloseHandle(p r0)'
    MessageBox MB_OK|MB_ICONEXCLAMATION "Schließe Kadercheck und starte das Setup erneut." /SD IDOK
    SetErrorLevel 1
    Abort
  closed:
!macroend

Function .onInit
  ${IfNot} ${RunningX64}
    MessageBox MB_OK|MB_ICONSTOP "Kadercheck benötigt 64-Bit-Windows." /SD IDOK
    Abort
  ${EndIf}
  !insertmacro CheckClosed
FunctionEnd

Function un.onInit
  !insertmacro CheckClosed
FunctionEnd

Var Stage
Section
  SetShellVarContext current
  CreateDirectory "$LOCALAPPDATA\Programs"
  GetTempFileName $Stage "$LOCALAPPDATA\Programs"
  IfErrors failed
  Delete "$Stage"
  SetOutPath "$Stage\new"
  IfErrors failed
  File /r "..\.desktop-build\payload\*"
  IfErrors failed
  WriteUninstaller "$Stage\new\Deinstallieren.exe"
  IfErrors failed
  SetOutPath "$Stage"
  IfFileExists "$INSTDIR\Kadercheck.exe" 0 activate
    ClearErrors
    Rename "$INSTDIR" "$Stage\old"
    IfErrors failed
  activate:
    ClearErrors
    Rename "$Stage\new" "$INSTDIR"
    IfErrors 0 installed
    IfFileExists "$Stage\old\Kadercheck.exe" 0 failed
    Rename "$Stage\old" "$INSTDIR"
  failed:
    SetErrorLevel 1
    MessageBox MB_OK|MB_ICONSTOP "Installation fehlgeschlagen. Schließe Kadercheck und prüfe den freien Speicherplatz." /SD IDOK
    Abort
  installed:
  SetOutPath "$INSTDIR"
  CreateShortcut "$DESKTOP\Kadercheck Desktop.lnk" "$INSTDIR\Kadercheck.exe"
  CreateShortcut "$SMPROGRAMS\Kadercheck Desktop.lnk" "$INSTDIR\Kadercheck.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KadercheckDesktop" "DisplayName" "Kadercheck Desktop"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KadercheckDesktop" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KadercheckDesktop" "DisplayIcon" "$INSTDIR\Kadercheck.exe"
  WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KadercheckDesktop" "UninstallString" '"$INSTDIR\Deinstallieren.exe"'
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KadercheckDesktop" "NoModify" 1
  WriteRegDWORD HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KadercheckDesktop" "NoRepair" 1
  IfFileExists "$Stage\old\Kadercheck.exe" 0 cleanup
    Push $INSTDIR
    StrCpy $INSTDIR "$Stage\old"
    !include "..\.desktop-build\uninstall-files.nsh"
    Delete "$INSTDIR\Deinstallieren.exe"
    Pop $INSTDIR
    RMDir "$Stage\old"
  cleanup:
    RMDir "$Stage"
SectionEnd

Section "Uninstall"
  SetShellVarContext current
  Delete "$DESKTOP\Kadercheck Desktop.lnk"
  Delete "$SMPROGRAMS\Kadercheck Desktop.lnk"
  DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\KadercheckDesktop"
  !include "..\.desktop-build\uninstall-files.nsh"
  Delete "$INSTDIR\Deinstallieren.exe"
  RMDir "$INSTDIR"
SectionEnd
