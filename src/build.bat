@echo off
setlocal
set CSC=%WINDIR%\Microsoft.NET\Framework\v4.0.30319\csc.exe
set SRC=src\AppModel.cs src\Program.cs src\UiControls.cs src\MainForm.cs
set REFS=/r:System.dll /r:System.Core.dll /r:System.Windows.Forms.dll /r:System.Drawing.dll
set FLAGS=/nologo /target:winexe /optimize+ /win32icon:app.ico /win32manifest:src\app.manifest

if not exist app.ico (
  echo Generating app.ico...
  %CSC% /nologo /target:exe /out:%TEMP%\AppCleanerMakeIcon.exe /r:System.Drawing.dll src\MakeIcon.cs || goto :fail
  %TEMP%\AppCleanerMakeIcon.exe app.ico || goto :fail
)

echo Building AppCleaner.exe (AnyCPU - 32/64-bit Windows)...
%CSC% %FLAGS% /platform:anycpu /out:AppCleaner.exe %REFS% %SRC% || goto :fail
echo Building AppCleaner-x86.exe (32-bit)...
%CSC% %FLAGS% /platform:x86 /out:AppCleaner-x86.exe %REFS% %SRC% || goto :fail
echo Building AppCleaner-x64.exe (64-bit)...
%CSC% %FLAGS% /platform:x64 /out:AppCleaner-x64.exe %REFS% %SRC% || goto :fail
echo.
echo Done. Portable executables ready with embedded app icon (no installer, no external DLLs).
exit /b 0

:fail
echo BUILD FAILED
exit /b 1
