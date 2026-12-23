; The right-click actions (Settings) are written by the app for this user only: take them away with it.
!macro OL_DEL EXT VERB
  DeleteRegKey HKCU "Software\Classes\SystemFileAssociations\.${EXT}\shell\Rozma.${VERB}"
!macroend
; The installer keeps a copy of itself for an updater this program does not use (about 100 MB): not kept.
!macro customInstall
  RMDir /r "$LOCALAPPDATA\rozma-updater"
!macroend
!macro customUnInstall
  RMDir /r "$LOCALAPPDATA\rozma-updater"
  ${ifNot} ${isUpdated}
    !insertmacro OL_DEL pdf merge
    !insertmacro OL_DEL pdf compress
    !insertmacro OL_DEL jpg compress
    !insertmacro OL_DEL jpeg compress
    !insertmacro OL_DEL png compress
    !insertmacro OL_DEL webp compress
    !insertmacro OL_DEL heic compress
    !insertmacro OL_DEL bmp compress
    !insertmacro OL_DEL tif compress
    !insertmacro OL_DEL tiff compress
    !insertmacro OL_DEL jpg pdf
    !insertmacro OL_DEL jpeg pdf
    !insertmacro OL_DEL png pdf
    !insertmacro OL_DEL webp pdf
    !insertmacro OL_DEL heic pdf
    !insertmacro OL_DEL bmp pdf
    !insertmacro OL_DEL tif pdf
    !insertmacro OL_DEL tiff pdf
    !insertmacro OL_DEL doc pdf
    !insertmacro OL_DEL docx pdf
    !insertmacro OL_DEL odt pdf
    !insertmacro OL_DEL rtf pdf
    !insertmacro OL_DEL xls pdf
    !insertmacro OL_DEL xlsx pdf
    !insertmacro OL_DEL ods pdf
    !insertmacro OL_DEL ppt pdf
    !insertmacro OL_DEL pptx pdf
    !insertmacro OL_DEL odp pdf
    DeleteRegKey HKCU "Software\Classes\Applications\Rozma.exe"
  ${endIf}
!macroend
