# AppCleaner Portable (Windows 32-bit & 64-bit)

A single-file, no-installer Windows utility for managing installed apps: **Force Stop**, **Clear Cache**, **Clear Data**, and **Force Uninstall** — similar to Android's app info actions, adapted for Windows.

## Files

| File | Architecture | Use |
|---|---|---|
| `AppCleaner.exe` | **AnyCPU (MSIL)** | **Recommended.** One portable exe that runs natively as 64-bit on x64 Windows and 32-bit on x86 Windows |
| `AppCleaner-x86.exe` | x86 (32-bit) | Explicit 32-bit build |
| `AppCleaner-x64.exe` | x64 (64-bit) | Explicit 64-bit build (requires 64-bit Windows) |
| `app.ico` | — | Custom multi-resolution app icon (16–256 px), embedded in all three executables |
| `src\*.cs`, `src\app.manifest`, `src\build.bat` | source | Rebuild with `src\build.bat` (uses the built-in .NET Framework 4 C# compiler; `src\MakeIcon.cs` regenerates `app.ico` if missing) |
| `preview.png` | — | Screenshot of the modernized interface |

No installation, no registry changes, no bundled DLLs — the custom icon is embedded inside each exe. Requires Windows 7 or newer with .NET Framework 4 (pre-installed on Windows 7/8/10/11).

## Modern interface

Rounded card layout with fixed header, resizable app list and detail panels, color-coded action buttons with icons and descriptions, owner-drawn lists, search box, colored activity log, and a modern confirmation dialog. All sections use correct dock order so nothing overlaps at any window size (min 1060×680), and DPI-aware scaling keeps fonts, badges and captions readable and unclipped at 100%, 150% and 200% display scaling. Rounded corners blend cleanly into their parent surface with no dark corner artifacts.

**Lag-free by design:** app discovery, folder-size calculation and process snapshots run on background threads; cached process snapshots (refreshed every 8 seconds with live UI process updates), cached drawing fonts/brushes and single-pass Win32 directory enumeration keep app selection and scrolling instant (no UI-thread disk scans or per-row GDI allocations). Sortable columns and search filtering preserve the selected app and sort order.

## What the actions do

- **Force Stop** — finds all running processes belonging to the selected app (by executable name, install folder, and file product name) and closes them gracefully, then force-kills the process tree (`taskkill /F /T`) if needed. Critical Windows processes are never touched.
- **Clear Cache** — deletes only cache/temp folders detected for that app, for example `...\Cache`, `...\Code Cache`, `...\GPUCache`, `...\CacheStorage`, `...\Temp`, plus matching entries under `%LOCALAPPDATA%\Temp` and `%TEMP%`.
- **Clear Data** — deletes the app's detected data folders under `%LOCALAPPDATA%`, `%APPDATA%`, `%PROGRAMDATA%`, and `%LOCALAPPDATA%\Packages` (UWP/MSIX), **including its cache**. Shows an explicit warning and requires confirmation.
- **Stop + Cache / Stop + Data + Cache** — combined actions; stopping first releases file locks so more files can be removed.
- **Force Uninstall** — for apps that refuse to uninstall normally. Stops all app processes, tries the app's official silent uninstaller (publisher `QuietUninstallString`, MSI `/X{GUID} /quiet /norestart`, Inno Setup `/VERYSILENT`, or `/S`) with a time limit, force-removes any leftover install folder, clears all data and cache, and removes every matching uninstall registry entry (including 32-bit `WOW6432Node` keys on 64-bit Windows), or calls `Remove-AppxPackage` and cleans the package's own folder for UWP/MSIX. The confirmation dialog lists the exact uninstall command, install folders, registry key and data paths, and requires an explicit acknowledgement checkbox. AppCleaner never uninstalls itself, and install-folder deletion is restricted to specific app folders beneath Program Files or user data roots (no roots, symlinks or junctions).

### How apps and folders are detected

Installed apps are read from:
- `HKLM\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall`
- `HKLM\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall` (32-bit apps on 64-bit Windows)
- `HKCU\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall` and its `WOW6432Node` counterpart
- UWP / MSIX package manifests under `%LOCALAPPDATA%\Packages` (including package executables for process detection)
- Common portable apps that only store data in AppData

For each app, data and cache locations are detected using known app mappings (Chrome, Edge, Firefox, VS Code, Discord, Telegram, Spotify, etc.) plus safe name matching in AppData, ProgramData and Temp. The confirmation dialog lists every path before deletion.

### Safety guards

- Deletion is restricted to specific entries inside `%LOCALAPPDATA%`, `%APPDATA%`, `%PROGRAMDATA%`, `%LOCALAPPDATA%\Temp` and `%TEMP%`. The roots themselves, Desktop, Documents, Downloads, `Windows`, `Program Files`, `Program Files (x86)`, and `%LOCALAPPDATA%\Packages` root are never deletable.
- App install folders (and folders containing `uninstall.exe`) are excluded from deletion.
- Symbolic links / directory junctions are skipped and never followed.
- Locked or in-use files are skipped and reported rather than aborting.
- **Administrator permission is required on launch.** Windows shows a UAC prompt when AppCleaner starts (both GUI and CLI), and the app re-elevates defensively if ever launched without admin rights. This lets Force Stop and Force Uninstall clean protected processes, Program Files folders and machine-wide registry entries reliably.

> **Note:** Clearing data is permanent (settings, tokens, saved local files). For browsers, sign in again afterwards. If an app stores data inside its install folder, that folder is intentionally protected — uninstall/reinstall is the right way to reset it.

## Command line

The same portable exe supports automation:

```text
AppCleaner.exe                                 Launch GUI (UAC admin prompt)
AppCleaner.exe --list [--filter TEXT]          List installed apps and detected sizes
AppCleaner.exe --info "App Name"               Show details, processes, paths, registry and uninstaller
AppCleaner.exe --paths "App Name"              Show data, cache and install folders only
AppCleaner.exe --stop "App Name" --yes         Force stop processes
AppCleaner.exe --cache "App Name" --yes        Clear cache
AppCleaner.exe --data "App Name" --yes         Clear data (includes cache)
AppCleaner.exe --all "App Name" --yes          Force stop + clear data + clear cache
AppCleaner.exe --uninstall "App Name" --yes    Force uninstall app + install folder + data
```

All CLI commands also run elevated (Windows prompts for Administrator permission at launch). Multiple quoted app names can be passed in one command, e.g. `--cache "Google Chrome" "Discord" --yes`. `--yes` is required for destructive CLI operations. `--help` prints the built-in usage reference.

## Build from source

```bat
src\build.bat
```

Compiles all three executables in the current folder using `C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe`.
