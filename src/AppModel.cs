using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using Microsoft.Win32;

namespace AppCleaner
{
    public class ProcessInfo
    {
        public int Id;
        public string Name;
        public string Path;
        public string ProductName;
    }

    public class RegistryEntry
    {
        public bool HiveLocalMachine;
        public bool View64;
        public string SubKey;
        public string Source;
    }

    public class AppInfo
    {
        public string Name;
        public string Version;
        public string Publisher;
        public string InstallLocation;
        public string DisplayIcon;
        public string UninstallString;
        public string QuietUninstallString;
        public string Source;
        public string RegistryKeyPath;
        public bool Registry64BitView;
        public bool RegistryIsHKLM;
        public string PackageFamilyName;
        public readonly List<RegistryEntry> RegistryEntries = new List<RegistryEntry>();
        public readonly List<string> ExeNames = new List<string>();
        public readonly List<string> DataDirs = new List<string>();
        public readonly List<string> CacheDirs = new List<string>();
        public long SizeBytes = -1;

        public string DisplayName
        {
            get { return string.IsNullOrEmpty(Name) ? "(unnamed)" : Name; }
        }

        /// <summary>Cached during background discovery so UI rendering never scans the disk.</summary>
        public long EstimatedSize
        {
            get
            {
                if (SizeBytes < 0) RefreshSize();
                return SizeBytes;
            }
        }

        public void RefreshSize()
        {
            SizeBytes = Engine.GetTotalSize(DataDirs.Concat(CacheDirs));
        }
    }

    public class DeleteResult
    {
        public long Bytes;
        public int Files;
        public int Directories;
        public readonly List<string> Failed = new List<string>();
        public readonly List<string> Processed = new List<string>();
    }

    public class UninstallResult
    {
        public string UninstallerCommand;
        public bool UninstallerAttempted;
        public bool UninstallerSucceeded;
        public readonly List<string> RemovedFolders = new List<string>();
        public readonly List<string> Failed = new List<string>();
        public bool RegistryRemoved;
        public DeleteResult DataResult = new DeleteResult();
    }

    public static class Engine
    {
        public static readonly string LocalAppData =
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        public static readonly string RoamingAppData =
            Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData);
        public static readonly string CommonAppData =
            Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData);
        public static readonly string TempPath = Path.GetTempPath();

        private static readonly string[] AllowedRoots = new string[]
        {
            LocalAppData, RoamingAppData, CommonAppData,
            Path.Combine(LocalAppData, "Temp"), TempPath
        };

        // Never kill these, even if a name match occurs.
        private static readonly HashSet<string> CriticalProcesses =
            new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                "system", "idle", "system idle process", "smss", "csrss", "wininit",
                "services", "lsass", "lsass.exe", "winlogon", "dwm", "fontdrvhost",
                "sihost", "svchost", "spoolsv", "explorer", "searchindexer",
                "securityhealthservice", "msmpeng", "tiworker", "trustedinstaller",
                "audiodg", "runtimebroker", "shellexperiencehost", "startmenuexperiencehost",
                "conhost", "powershell", "cmd", "appcleaner", "appcleaner-x86", "appcleaner-x64"
            };

        // Generic words that must never be used alone to match a folder.
        private static readonly HashSet<string> StopWords =
            new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                "microsoft", "google", "apple", "adobe", "inc", "corp", "corporation",
                "company", "co", "ltd", "llc", "software", "technologies", "technology",
                "systems", "solutions", "windows", "win32", "win64", "app", "application",
                "the", "for", "and", "of", "with", "version", "update", "setup", "installer",
                "redistributable", "runtime", "package", "manager", "desktop", "client",
                "service", "services", "tools", "tool", "plugin", "addon", "extension",
                "language", "pack", "x64", "x86", "bit", "32", "64", "free", "pro", "plus",
                "intel", "intelr", "amd", "nvidia", "realtek", "qualcomm", "broadcom",
                "samsung", "dell", "lenovo", "asus", "acer", "logitech", "razer",
                "corsair", "galaxy", "driver", "drivers", "hardware", "firmware",
                "bios", "oem", "device", "devices", "control", "center", "companion",
                "common", "components", "setup", "helper", "updater", "update"
            };

        [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
        private struct Win32FindData
        {
            public uint FileAttributes;
            public uint CreationTimeLow, CreationTimeHigh;
            public uint LastAccessTimeLow, LastAccessTimeHigh;
            public uint LastWriteTimeLow, LastWriteTimeHigh;
            public uint FileSizeHigh, FileSizeLow;
            public uint Reserved0, Reserved1;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)] public string FileName;
            [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 14)] public string AlternateFileName;
        }

        private const uint FILE_ATTRIBUTE_DIRECTORY = 0x10;
        private const uint FILE_ATTRIBUTE_REPARSE_POINT = 0x400;

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern IntPtr FindFirstFile(string lpFileName, out Win32FindData lpFindFileData);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        private static extern bool FindNextFile(IntPtr hFindFile, out Win32FindData lpFindFileData);

        [DllImport("kernel32.dll")]
        private static extern bool FindClose(IntPtr hFindFile);

        private class ProcessSnapshotEntry
        {
            public int Id;
            public string Exe;
            public string Path;
            public string Product;
        }

        private static readonly object SnapshotLock = new object();
        private static List<ProcessSnapshotEntry> _procSnapshot = new List<ProcessSnapshotEntry>();
        private static DateTime _procSnapshotTime = DateTime.MinValue;
        /// <summary>Incremented whenever the process snapshot is refreshed, so the UI can update live.</summary>
        public static int SnapshotVersion;

        private static readonly string[] CacheIndicators = new string[]
        {
            "cache", "caches", "cachedata", "cachestorage", "gpucache", "code cache",
            "http cache", "temp", "tmp", "temporary", "cachefiles", "diskcache",
            "cache2", "gpu cache", "shadercache", "d3dscache", "service worker"
        };
        private static readonly Regex WordCache = new Regex(
            @"(^|[\s._-])(cache|caches|temp|tmp|temporary)([\s._-]|$)",
            RegexOptions.IgnoreCase | RegexOptions.Compiled);

        // Known exe names and data folder hints for popular apps, used as a fallback
        // when uninstall entries do not contain an icon or install location.
        private static readonly Dictionary<string, string[]> KnownApps =
            new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase)
            {
                { "google chrome",       new[] { "chrome.exe" } },
                { "chrome",              new[] { "chrome.exe" } },
                { "microsoft edge",      new[] { "msedge.exe" } },
                { "edge",                new[] { "msedge.exe" } },
                { "mozilla firefox",     new[] { "firefox.exe" } },
                { "firefox",             new[] { "firefox.exe" } },
                { "brave",               new[] { "brave.exe" } },
                { "opera",               new[] { "opera.exe" } },
                { "vivaldi",             new[] { "vivaldi.exe" } },
                { "thunderbird",         new[] { "thunderbird.exe" } },
                { "visual studio code",  new[] { "code.exe" } },
                { "vscode",              new[] { "code.exe" } },
                { "discord",             new[] { "discord.exe" } },
                { "telegram",            new[] { "telegram.exe" } },
                { "whatsapp",            new[] { "whatsapp.exe" } },
                { "spotify",             new[] { "spotify.exe" } },
                { "slack",               new[] { "slack.exe" } },
                { "zoom",                new[] { "zoom.exe" } },
                { "microsoft teams",     new[] { "teams.exe", "ms-teams.exe" } },
                { "vlc",                 new[] { "vlc.exe" } },
                { "notepad++",           new[] { "notepad++.exe" } },
                { "7-zip",               new[] { "7zfm.exe", "7z.exe" } },
                { "steam",               new[] { "steam.exe" } },
                { "epic games",          new[] { "epicgameslauncher.exe" } },
                { "gimp",                new[] { "gimp-2.10.exe", "gimp console.exe" } },
                { "itunes",              new[] { "itunes.exe" } },
                { "dropbox",             new[] { "dropbox.exe" } },
                { "onedrive",            new[] { "onedrive.exe" } },
                { "skype",               new[] { "skype.exe" } },
                { "libreoffice",         new[] { "soffice.bin", "soffice.exe" } },
                { "java",                new[] { "javaw.exe", "java.exe" } },
                { "node.js",             new[] { "node.exe" } },
                { "python",              new[] { "python.exe", "pythonw.exe" } }
            };

        // Vendor\Product subpaths under LocalAppData / RoamingAppData / ProgramData.
        private static readonly Dictionary<string, string[]> KnownPaths =
            new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase)
            {
                { "google chrome", new[] { "L|Google\\Chrome", "R|Google\\Chrome", "P|Google\\Chrome" } },
                { "microsoft edge", new[] { "L|Microsoft\\Edge", "R|Microsoft\\Edge" } },
                { "mozilla firefox", new[] { "R|Mozilla\\Firefox", "L|Mozilla\\Firefox" } },
                { "visual studio code", new[] { "R|Code", "L|Code" } },
                { "discord", new[] { "R|discord", "L|Discord" } },
                { "telegram", new[] { "R|Telegram", "L|Telegram Desktop" } },
                { "spotify", new[] { "R|Spotify", "L|Spotify" } },
                { "steam", new[] { "L|Steam", "R|Steam" } },
                { "microsoft teams", new[] { "R|Microsoft\\Teams", "L|Microsoft\\Teams", "L|Packages" } },
                { "dropbox", new[] { "R|Dropbox", "L|Dropbox" } },
                { "notepad++", new[] { "R|Notepad++", "L|Notepad++" } },
                { "vlc", new[] { "R|vlc", "L|vlc" } }
            };

        private static readonly HashSet<string> VendorFolders =
            new HashSet<string>(StringComparer.OrdinalIgnoreCase)
            {
                "google", "microsoft", "mozilla", "adobe", "apple", "jetbrains",
                "electronic arts", "epic games", "amazon", "oracle", "java",
                "discord", "code", "telegram", "spotify", "steam", "obsidian",
                "chromium", "brave", "opera software", "vivaldi", "postman"
            };

        private static readonly Regex NonAlnum = new Regex("[^a-z0-9]+", RegexOptions.IgnoreCase | RegexOptions.Compiled);

        public static string SanitizeName(string name)
        {
            if (string.IsNullOrEmpty(name)) return "";
            char[] invalid = Path.GetInvalidFileNameChars();
            StringBuilder sb = new StringBuilder(name.Length);
            foreach (char c in name)
            {
                if (Array.IndexOf(invalid, c) >= 0 || c == ',' || c == ';')
                    sb.Append(' ');
                else
                    sb.Append(c);
            }
            return Regex.Replace(sb.ToString(), @"\s+", " ").Trim();
        }

        public static string Compact(string s)
        {
            return NonAlnum.Replace(s ?? "", "").ToLowerInvariant();
        }

        private static bool IsSelfApp(AppInfo app)
        {
            string c = Compact(app.Name);
            return c == "appcleaner" || c == "appcleanerx86" || c == "appcleanerx64";
        }

        private static string[] SignificantTokens(string name)
        {
            string[] parts = Regex.Split(name ?? "", @"[^a-zA-Z0-9+#.]+");
            return parts.Where(p => p.Length >= 3 && !StopWords.Contains(p)).ToArray();
        }

        private static bool MatchesName(string candidate, string appName)
        {
            if (string.IsNullOrEmpty(candidate)) return false;
            string c = Compact(candidate);
            string a = Compact(appName);
            if (c.Length < 3) return false;
            if (c == a) return true;
            if (SanitizeName(appName).Equals(candidate, StringComparison.OrdinalIgnoreCase)) return true;

            string[] tokens = SignificantTokens(appName);
            if (tokens.Length == 0) return false;

            // Every distinctive token of the app should appear in the folder name,
            // OR the folder name itself is a distinctive token of the app name.
            bool allTokens = tokens.All(t => c.Contains(t.ToLowerInvariant()));
            bool folderIsToken = tokens.Any(t => t.Length >= 4 &&
                (c == t.ToLowerInvariant() || c == (t.ToLowerInvariant() + "app") || c == (t.ToLowerInvariant() + "data")));
            return allTokens || folderIsToken;
        }

        public static List<AppInfo> DiscoverApps()
        {
            RefreshProcessSnapshot(true);
            Dictionary<string, AppInfo> map = new Dictionary<string, AppInfo>(StringComparer.OrdinalIgnoreCase);
            bool is64 = Environment.Is64BitOperatingSystem;
            RegistryView view = is64 ? RegistryView.Registry64 : RegistryView.Default;
            RegistryHive[] hives = new RegistryHive[] { RegistryHive.LocalMachine, RegistryHive.CurrentUser };
            string[] subkeys = new string[]
            {
                @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
                @"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"
            };

            foreach (RegistryHive hive in hives)
            {
                using (RegistryKey baseKey = RegistryKey.OpenBaseKey(hive, view))
                {
                    foreach (string sub in subkeys)
                    {
                        try
                        {
                            using (RegistryKey parent = baseKey.OpenSubKey(sub))
                            {
                                if (parent == null) continue;
                                foreach (string keyName in parent.GetSubKeyNames())
                                {
                                    try
                                    {
                                        using (RegistryKey key = parent.OpenSubKey(keyName))
                                        {
                                            if (key == null) continue;
                                            string displayName = key.GetValue("DisplayName") as string;
                                            if (string.IsNullOrWhiteSpace(displayName)) continue;
                                            if (key.GetValue("SystemComponent") as int? == 1) continue;
                                            if (key.GetValue("ParentKeyName") != null) continue;
                                            if (displayName.StartsWith("Microsoft Visual C++", StringComparison.OrdinalIgnoreCase) ||
                                                displayName.IndexOf("Redistributable", StringComparison.OrdinalIgnoreCase) >= 0)
                                                continue;

                                            AppInfo app = new AppInfo();
                                            app.Name = displayName.Trim();
                                            app.Version = key.GetValue("DisplayVersion") as string ?? "";
                                            app.Publisher = key.GetValue("Publisher") as string ?? "";
                                            app.InstallLocation = key.GetValue("InstallLocation") as string ?? "";
                                            app.DisplayIcon = key.GetValue("DisplayIcon") as string ?? "";
                                            app.UninstallString = key.GetValue("UninstallString") as string ?? "";
                                            app.QuietUninstallString = key.GetValue("QuietUninstallString") as string ?? "";
                                            app.RegistryKeyPath = sub + "\\" + keyName;
                                            // Keys are opened literally in the Registry64 view on 64-bit OS,
                                            // so removal must use the exact same view (no double WOW6432Node redirect).
                                            app.Registry64BitView = is64;
                                            app.RegistryIsHKLM = hive == RegistryHive.LocalMachine;
                                            app.Source = app.RegistryIsHKLM
                                                ? (sub.Contains("WOW6432Node") ? "HKLM 32-bit" : "HKLM 64-bit")
                                                : "HKCU";
                                            app.RegistryEntries.Add(new RegistryEntry
                                            {
                                                HiveLocalMachine = app.RegistryIsHKLM,
                                                View64 = is64,
                                                SubKey = app.RegistryKeyPath,
                                                Source = app.Source
                                            });
                                            AddOrMerge(map, app);
                                        }
                                    }
                                    catch { /* unreadable key */ }
                                }
                            }
                        }
                        catch { /* key missing */ }
                    }
                }
            }

            DiscoverUwpPackages(map);
            DiscoverPortableApps(map);

            List<AppInfo> result = map.Values.OrderBy(a => a.DisplayName, StringComparer.OrdinalIgnoreCase).ToList();
            foreach (AppInfo app in result)
            {
                FillExeNames(app);
                FillPaths(app);
            }
            Parallel.ForEach(result,
                new ParallelOptions { MaxDegreeOfParallelism = 4 },
                delegate(AppInfo app) { app.RefreshSize(); });
            return result;
        }

        private static void AddOrMerge(Dictionary<string, AppInfo> map, AppInfo app)
        {
            string key = Compact(app.Name);
            if (key.Length == 0) return;
            AppInfo existing;
            if (map.TryGetValue(key, out existing))
            {
                if (string.IsNullOrEmpty(existing.InstallLocation)) existing.InstallLocation = app.InstallLocation;
                if (string.IsNullOrEmpty(existing.DisplayIcon)) existing.DisplayIcon = app.DisplayIcon;
                if (string.IsNullOrEmpty(existing.UninstallString)) existing.UninstallString = app.UninstallString;
                if (string.IsNullOrEmpty(existing.QuietUninstallString)) existing.QuietUninstallString = app.QuietUninstallString;
                if (string.IsNullOrEmpty(existing.Version)) existing.Version = app.Version;
                if (string.IsNullOrEmpty(existing.Publisher)) existing.Publisher = app.Publisher;
                if (string.IsNullOrEmpty(existing.RegistryKeyPath)) existing.RegistryKeyPath = app.RegistryKeyPath;
                if (string.IsNullOrEmpty(existing.PackageFamilyName)) existing.PackageFamilyName = app.PackageFamilyName;
                foreach (RegistryEntry entry in app.RegistryEntries)
                {
                    bool present = existing.RegistryEntries.Any(e =>
                        e.HiveLocalMachine == entry.HiveLocalMachine &&
                        e.View64 == entry.View64 &&
                        e.SubKey.Equals(entry.SubKey, StringComparison.OrdinalIgnoreCase));
                    if (!present) existing.RegistryEntries.Add(entry);
                }
                return;
            }
            map.Add(key, app);
        }

        private static void DiscoverUwpPackages(Dictionary<string, AppInfo> map)
        {
            string packagesRoot = Path.Combine(LocalAppData, "Packages");
            if (!Directory.Exists(packagesRoot)) return;
            try
            {
                foreach (string dir in Directory.GetDirectories(packagesRoot))
                {
                    string manifest = Path.Combine(dir, "AppxManifest.xml");
                    if (!File.Exists(manifest)) continue;
                    string name = Path.GetFileName(dir);
                    string family = name;
                    List<string> manifestExes = new List<string>();
                    try
                    {
                        string xml = File.ReadAllText(manifest, Encoding.UTF8);
                        Match m = Regex.Match(xml, @"<DisplayName[^>]*>([^<]+)</DisplayName>");
                        if (m.Success && !string.IsNullOrWhiteSpace(m.Value))
                        {
                            string candidate = m.Groups[1].Value.Trim();
                            if (!candidate.StartsWith("ms-resource:") && candidate.Length > 1)
                                name = candidate;
                        }
                        foreach (Match appTag in Regex.Matches(xml, @"<Application\b[^>]*>", RegexOptions.IgnoreCase))
                        {
                            Match exe = Regex.Match(appTag.Value, @"Executable\s*=\s*""([^""]+\.exe)""", RegexOptions.IgnoreCase);
                            if (exe.Success)
                            {
                                string fn = Path.GetFileName(exe.Groups[1].Value.Replace('/', '\\'));
                                if (!string.IsNullOrEmpty(fn)) manifestExes.Add(fn);
                            }
                        }
                    }
                    catch { }

                    AppInfo app = new AppInfo();
                    app.Name = name;
                    app.Source = "UWP / MSIX";
                    app.InstallLocation = "";
                    app.PackageFamilyName = family;
                    app.ExeNames.AddRange(manifestExes.Distinct(StringComparer.OrdinalIgnoreCase));
                    app.DataDirs.Add(dir);
                    foreach (string sub in new[] { "LocalCache", "TempState", "LocalState\\Cache" })
                    {
                        string p = Path.Combine(dir, sub);
                        if (Directory.Exists(p)) app.CacheDirs.Add(p);
                    }
                    AddOrMerge(map, app);
                }
            }
            catch { }
        }

        // Apps that keep data in AppData but are not in the uninstall registry
        // (portable / Microsoft Store / user-installed tools).
        private static void DiscoverPortableApps(Dictionary<string, AppInfo> map)
        {
            string[] hints = new string[]
            {
                "Discord", "Telegram Desktop", "Spotify", "Slack", "Obsidian",
                "Postman", "Code", "Figma", "Zoom", "WhatsApp", "Signal",
                "Cursor", "BraveSoftware", "Vivaldi", "Opera Software", "GIMP"
            };
            string[] roots = new string[] { RoamingAppData, LocalAppData };
            foreach (string hint in hints)
            {
                foreach (string root in roots)
                {
                    string path = Path.Combine(root, hint);
                    if (!Directory.Exists(path)) continue;
                    string appName = hint == "Code" ? "Visual Studio Code" :
                                     hint == "Telegram Desktop" ? "Telegram" :
                                     hint == "BraveSoftware" ? "Brave" : hint;
                    if (map.ContainsKey(Compact(appName))) continue;
                    AppInfo app = new AppInfo();
                    app.Name = appName;
                    app.Source = "AppData (portable)";
                    AddOrMerge(map, app);
                }
            }
        }

        private static void FillExeNames(AppInfo app)
        {
            HashSet<string> names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            if (!string.IsNullOrEmpty(app.DisplayIcon))
            {
                string icon = app.DisplayIcon.Split(',')[0].Trim().Trim('"');
                if (!string.IsNullOrEmpty(icon))
                {
                    try
                    {
                        if (Directory.Exists(icon))
                        {
                            foreach (string exe in Directory.GetFiles(icon, "*.exe"))
                                names.Add(Path.GetFileName(exe));
                        }
                        else if (File.Exists(icon) && icon.EndsWith(".exe", StringComparison.OrdinalIgnoreCase))
                        {
                            names.Add(Path.GetFileName(icon));
                        }
                    }
                    catch { }
                }
            }

            if (!string.IsNullOrEmpty(app.InstallLocation) && Directory.Exists(app.InstallLocation))
            {
                try
                {
                    foreach (string exe in Directory.GetFiles(app.InstallLocation, "*.exe", SearchOption.TopDirectoryOnly))
                        names.Add(Path.GetFileName(exe));
                }
                catch { }
            }

            // Explicit known aliases for this app name.
            foreach (KeyValuePair<string, string[]> kv in KnownApps)
            {
                if (app.Name.IndexOf(kv.Key, StringComparison.OrdinalIgnoreCase) >= 0 ||
                    Compact(app.Name) == Compact(kv.Key))
                {
                    foreach (string s in kv.Value) names.Add(s);
                }
            }

            // Fallback: build candidate executable names from sanitized app name.
            string clean = SanitizeName(app.Name);
            if (clean.Length > 0)
            {
                names.Add(clean + ".exe");
                string compact = Compact(app.Name);
                if (compact.Length >= 3) names.Add(compact + ".exe");
            }

            app.ExeNames.AddRange(names.OrderBy(n => n, StringComparer.OrdinalIgnoreCase));
        }

        /// <summary>Never delete an application's installation folder (would break/uninstall it).</summary>
        private static bool IsInstallDirectory(string path, AppInfo app)
        {
            if (string.IsNullOrEmpty(path)) return true;
            string full = Path.GetFullPath(path).TrimEnd('\\', '/');
            if (!string.IsNullOrEmpty(app.InstallLocation))
            {
                string inst = Path.GetFullPath(app.InstallLocation).TrimEnd('\\', '/');
                if (inst.Length >= 4 &&
                    (full.Equals(inst, StringComparison.OrdinalIgnoreCase) ||
                     full.StartsWith(inst + "\\", StringComparison.OrdinalIgnoreCase)))
                    return true;
            }
            try
            {
                if (Directory.Exists(full) &&
                    File.Exists(Path.Combine(full, "uninstall.exe")))
                    return true;
            }
            catch { }
            return false;
        }

        private static void FillPaths(AppInfo app)
        {
            HashSet<string> data = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            HashSet<string> cache = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

            foreach (string d in app.DataDirs)
                if (IsSafeToDeleteForApp(d, app) && !IsInstallDirectory(d, app)) data.Add(d);
            foreach (string c in app.CacheDirs)
                if (IsSafeToDeleteForApp(c, app) && !IsInstallDirectory(c, app)) cache.Add(c);

            // Known vendor\product locations.
            foreach (KeyValuePair<string, string[]> kv in KnownPaths)
            {
                if (Compact(app.Name) != Compact(kv.Key) &&
                    !(kv.Key.Length >= 5 && app.Name.IndexOf(kv.Key, StringComparison.OrdinalIgnoreCase) >= 0 &&
                      Compact(app.Name).Length <= Compact(kv.Key).Length + 12))
                    continue;
                foreach (string hint in kv.Value)
                {
                    string root = hint.Substring(0, 1) == "L" ? LocalAppData :
                                  hint.Substring(0, 1) == "R" ? RoamingAppData : CommonAppData;
                    string path = Path.Combine(root, hint.Substring(2));
                    if (path.StartsWith(Path.Combine(LocalAppData, "Packages"), StringComparison.OrdinalIgnoreCase)) continue;
                    if (IsSafeToDeleteForApp(path, app) && !IsInstallDirectory(path, app)) data.Add(path);
                }
            }

            string[] scanRoots = new string[]
            {
                LocalAppData, RoamingAppData, CommonAppData,
                Path.Combine(LocalAppData, "Temp"), TempPath
            };

            foreach (string root in scanRoots)
            {
                if (!Directory.Exists(root)) continue;
                bool isTempRoot = root.Equals(TempPath, StringComparison.OrdinalIgnoreCase) ||
                                  root.Equals(Path.Combine(LocalAppData, "Temp"), StringComparison.OrdinalIgnoreCase);
                string[] children;
                try { children = Directory.GetFileSystemEntries(root); }
                catch { continue; }

                foreach (string child in children)
                {
                    string leaf = Path.GetFileName(child);
                    if (leaf.StartsWith("Packages", StringComparison.OrdinalIgnoreCase) &&
                        root.Equals(LocalAppData, StringComparison.OrdinalIgnoreCase)) continue;

                    bool nameMatch = MatchesName(leaf, app.Name);
                    bool vendorFolder = Directory.Exists(child) && VendorFolders.Contains(leaf);
                    if (!nameMatch && !vendorFolder) continue;

                    if (nameMatch && IsSafeToDeleteForApp(child, app) && !IsInstallDirectory(child, app))
                    {
                        if (isTempRoot) cache.Add(child);
                        else data.Add(child);
                    }

                    // Vendor\Product one level down, e.g. Google\Chrome, Microsoft\Edge.
                    if (vendorFolder)
                    {
                        string[] subs;
                        try { subs = Directory.GetFileSystemEntries(child); }
                        catch { continue; }
                        foreach (string sub in subs)
                        {
                            if (!MatchesName(Path.GetFileName(sub), app.Name)) continue;
                            if (!IsSafeToDeleteForApp(sub, app) || IsInstallDirectory(sub, app)) continue;
                            if (isTempRoot) cache.Add(sub);
                            else data.Add(sub);
                        }
                    }
                }
            }

            // Extract dedicated cache folders from each discovered data directory.
            foreach (string dir in data.ToArray())
            {
                if (!Directory.Exists(dir)) continue;
                FindCacheFolders(dir, 0, cache, 4, app);
            }

            List<string> finalData = app.DataDirs.Concat(data.Where(d => !cache.Contains(d)))
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .OrderBy(d => d, StringComparer.OrdinalIgnoreCase).ToList();
            app.DataDirs.Clear();
            app.DataDirs.AddRange(finalData);
            app.CacheDirs.Clear();
            app.CacheDirs.AddRange(cache.OrderBy(d => d, StringComparer.OrdinalIgnoreCase));
        }

        private static void FindCacheFolders(string dir, int depth, HashSet<string> cache, int maxDepth, AppInfo app)
        {
            if (depth > maxDepth) return;
            if (!IsSafeToDeleteForApp(dir, app)) return;
            string leaf = Path.GetFileName(dir);
            if (depth > 0 && IsCacheName(leaf))
            {
                cache.Add(dir);
                return; // do not go deeper inside a cache folder
            }
            string[] children;
            try { children = Directory.GetDirectories(dir); }
            catch { return; }
            foreach (string child in children)
            {
                if (!IsSafeToDeleteForApp(child, app)) continue;
                FindCacheFolders(child, depth + 1, cache, maxDepth, app);
            }
        }

        private static bool IsCacheName(string leaf)
        {
            if (string.IsNullOrEmpty(leaf)) return false;
            string lower = leaf.ToLowerInvariant();
            if (CacheIndicators.Any(k => lower.Equals(k, StringComparison.OrdinalIgnoreCase))) return true;
            // Avoid false positives such as "Templates" or "Attempt" containing "temp".
            return WordCache.IsMatch(leaf) || lower.EndsWith("cache", StringComparison.Ordinal);
        }

        private static bool IsForbiddenPrefix(string full, bool blockProgramFiles)
        {
            string winDir = Environment.GetFolderPath(Environment.SpecialFolder.Windows);
            string programFiles = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
            string programFilesX86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
            string userProfile = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);

            List<string> forbiddenPrefixes = new List<string>();
            forbiddenPrefixes.Add(winDir);
            if (blockProgramFiles)
            {
                forbiddenPrefixes.Add(programFiles);
                forbiddenPrefixes.Add(programFilesX86);
            }
            else
            {
                forbiddenPrefixes.Add(Path.Combine(programFiles, "Common Files"));
                forbiddenPrefixes.Add(Path.Combine(programFilesX86, "Common Files"));
            }
            forbiddenPrefixes.AddRange(new string[]
            {
                Path.Combine(userProfile, "Desktop"),
                Path.Combine(userProfile, "Documents"),
                Path.Combine(userProfile, "Pictures"),
                Path.Combine(userProfile, "Videos"),
                Path.Combine(userProfile, "Downloads"),
                Path.Combine(LocalAppData, "Packages"),
                Path.Combine(RoamingAppData, "Microsoft", "Windows"),
                Path.Combine(LocalAppData, "Microsoft", "Windows"),
                Path.Combine(CommonAppData, "Microsoft", "Windows")
            });
            foreach (string f in forbiddenPrefixes)
            {
                if (!string.IsNullOrEmpty(f) &&
                    (full.Equals(f, StringComparison.OrdinalIgnoreCase) ||
                     full.StartsWith(f + "\\", StringComparison.OrdinalIgnoreCase)))
                    return true;
            }
            return false;
        }

        /// <summary>Reparse points (symlinks / junctions) are never followed or deleted.</summary>
        private static bool HasReparsePoint(string root, string relative)
        {
            string cur = root;
            foreach (string segment in relative.Split('\\'))
            {
                cur = Path.Combine(cur, segment);
                if (!Directory.Exists(cur) && !File.Exists(cur)) continue;
                if ((File.GetAttributes(cur) & FileAttributes.ReparsePoint) != 0) return true;
            }
            return false;
        }

        /// <summary>Safety gate: only allow deletion of specific app entries inside user data roots.</summary>
        public static bool IsSafeToDelete(string path)
        {
            if (string.IsNullOrWhiteSpace(path)) return false;
            string full;
            try { full = Path.GetFullPath(path.Trim().TrimEnd('\\', '/')); }
            catch { return false; }
            if (full.Length < 4 || IsForbiddenPrefix(full, true)) return false;

            string matchedRoot = null;
            foreach (string root in AllowedRoots)
            {
                if (string.IsNullOrEmpty(root)) continue;
                string r = Path.GetFullPath(root).TrimEnd('\\', '/');
                if (full.StartsWith(r + "\\", StringComparison.OrdinalIgnoreCase))
                {
                    matchedRoot = r;
                    break;
                }
            }
            if (matchedRoot == null) return false;

            string relative = full.Substring(matchedRoot.Length + 1);
            return IsSafeExistingPath(matchedRoot, relative, full);
        }

        /// <summary>
        /// Allows a UWP/MSIX app's own package folder (direct child of LocalAppData\Packages)
        /// and entries beneath it, while the Packages root itself remains forbidden.
        /// </summary>
        private static bool IsSafeUwpPath(string path, AppInfo app)
        {
            if (app == null || app.Source != "UWP / MSIX" ||
                string.IsNullOrWhiteSpace(app.PackageFamilyName)) return false;
            string full;
            try { full = Path.GetFullPath(path.Trim().TrimEnd('\\', '/')); }
            catch { return false; }
            string packagesRoot = Path.GetFullPath(Path.Combine(LocalAppData, "Packages")).TrimEnd('\\', '/');
            if (!full.StartsWith(packagesRoot + "\\", StringComparison.OrdinalIgnoreCase)) return false;
            string relative = full.Substring(packagesRoot.Length + 1);
            if (string.IsNullOrWhiteSpace(relative) || relative.IndexOf("..", StringComparison.Ordinal) >= 0) return false;
            string family = app.PackageFamilyName.TrimEnd('\\', '/');
            string first = relative.Split('\\')[0];
            if (!first.Equals(family, StringComparison.OrdinalIgnoreCase)) return false;
            return IsSafeExistingPath(packagesRoot, relative, full);
        }

        private static bool IsSafeExistingPath(string root, string relative, string full)
        {
            if (string.IsNullOrWhiteSpace(relative) || relative.IndexOf("..", StringComparison.Ordinal) >= 0)
                return false;
            try
            {
                if (HasReparsePoint(root, relative)) return false;
                return Directory.Exists(full) || File.Exists(full);
            }
            catch { return false; }
        }

        /// <summary>Safety gate with app-aware UWP exception; used for actual deletions.</summary>
        public static bool IsSafeToDeleteForApp(string path, AppInfo app)
        {
            return IsSafeToDelete(path) || IsSafeUwpPath(path, app);
        }

        /// <summary>
        /// Safety gate for Force Uninstall: allows a specific app folder beneath Program Files
        /// or user data roots, but never a root itself or a symlink/junction.
        /// </summary>
        public static bool IsSafeToUninstallDirectory(string path, AppInfo app)
        {
            if (app == null || IsSelfApp(app)) return false;
            if (string.IsNullOrWhiteSpace(path)) return false;
            string full;
            try { full = Path.GetFullPath(path.Trim().TrimEnd('\\', '/')); }
            catch { return false; }
            if (full.Length < 5 || IsForbiddenPrefix(full, false)) return false;

            string[] roots = new string[]
            {
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                LocalAppData, RoamingAppData, CommonAppData
            };
            string matchedRoot = null;
            foreach (string root in roots)
            {
                if (string.IsNullOrEmpty(root)) continue;
                string r = Path.GetFullPath(root).TrimEnd('\\', '/');
                if (full.StartsWith(r + "\\", StringComparison.OrdinalIgnoreCase))
                {
                    matchedRoot = r;
                    break;
                }
            }
            if (matchedRoot == null) return false;

            string relative = full.Substring(matchedRoot.Length + 1);
            if (string.IsNullOrWhiteSpace(relative) || relative.IndexOf("..", StringComparison.Ordinal) >= 0)
                return false;
            if (relative.Equals("Temp", StringComparison.OrdinalIgnoreCase) ||
                relative.StartsWith("Temp\\", StringComparison.OrdinalIgnoreCase)) return false;

            try
            {
                if (HasReparsePoint(matchedRoot, relative)) return false;
                return Directory.Exists(full);
            }
            catch { return false; }
        }

        public static long GetTotalSize(IEnumerable<string> paths)
        {
            List<string> unique = new List<string>();
            foreach (string p in paths)
            {
                if (string.IsNullOrWhiteSpace(p)) continue;
                try { unique.Add(Path.GetFullPath(p.Trim().TrimEnd('\\', '/'))); }
                catch { }
            }
            // Skip paths nested inside another path: avoids double counting and double disk walks.
            List<string> top = new List<string>();
            foreach (string p in unique)
            {
                bool nested = false;
                foreach (string q in unique)
                {
                    if (!object.ReferenceEquals(p, q) && !p.Equals(q, StringComparison.OrdinalIgnoreCase) &&
                        p.StartsWith(q + "\\", StringComparison.OrdinalIgnoreCase))
                    { nested = true; break; }
                }
                if (!nested) top.Add(p);
            }

            long bytes = 0;
            foreach (string p in top)
            {
                try
                {
                    if (File.Exists(p)) bytes += SafeFileLength(p);
                    else if (Directory.Exists(p)) bytes += GetDirectorySizeFast(p);
                }
                catch { /* locked or access denied */ }
            }
            return bytes;
        }

        private static long SafeFileLength(string path)
        {
            try { return new FileInfo(path).Length; }
            catch { return 0; }
        }

        /// <summary>
        /// Single-pass Win32 directory enumeration: file sizes come with the find data,
        /// avoiding one FileInfo stat syscall per file. Never follows reparse points.
        /// </summary>
        private static long GetDirectorySizeFast(string root)
        {
            long bytes = 0;
            Stack<string> stack = new Stack<string>();
            stack.Push(root);
            while (stack.Count > 0)
            {
                string dir = stack.Pop();
                Win32FindData data;
                IntPtr handle = FindFirstFile(Path.Combine(dir, "*"), out data);
                if (handle == new IntPtr(-1)) continue;
                try
                {
                    do
                    {
                        if (data.FileName == "." || data.FileName == "..") continue;
                        if ((data.FileAttributes & FILE_ATTRIBUTE_REPARSE_POINT) != 0) continue;
                        if ((data.FileAttributes & FILE_ATTRIBUTE_DIRECTORY) != 0)
                            stack.Push(Path.Combine(dir, data.FileName));
                        else
                            bytes += ((long)data.FileSizeHigh << 32) | data.FileSizeLow;
                    }
                    while (FindNextFile(handle, out data));
                }
                catch { /* inaccessible entry */ }
                finally { FindClose(handle); }
            }
            return bytes;
        }

        /// <summary>
        /// Builds a lightweight process snapshot once (MainModule + FileVersionInfo are expensive)
        /// so selecting apps or confirming actions never blocks the UI thread.
        /// </summary>
        public static void RefreshProcessSnapshot(bool force = false)
        {
            lock (SnapshotLock)
            {
                if (!force && (DateTime.UtcNow - _procSnapshotTime).TotalSeconds < 4)
                    return;
                List<ProcessSnapshotEntry> list = new List<ProcessSnapshotEntry>();
                Process[] processes;
                try { processes = Process.GetProcesses(); }
                catch { processes = new Process[0]; }
                foreach (Process p in processes)
                {
                    try
                    {
                        string procName = p.ProcessName;
                        if (CriticalProcesses.Contains(procName)) continue;
                        string path = "";
                        try { path = p.MainModule.FileName; }
                        catch { /* 32/64-bit or protected process */ }
                        string product = "";
                        if (!string.IsNullOrEmpty(path))
                        {
                            try { product = FileVersionInfo.GetVersionInfo(path).ProductName ?? ""; }
                            catch { }
                        }
                        ProcessSnapshotEntry entry = new ProcessSnapshotEntry();
                        entry.Id = p.Id;
                        entry.Exe = procName + ".exe";
                        entry.Path = path;
                        entry.Product = product;
                        list.Add(entry);
                    }
                    catch { /* process exited during enumeration */ }
                }
                _procSnapshot = list;
                _procSnapshotTime = DateTime.UtcNow;
                SnapshotVersion++;
            }
        }

        public static List<ProcessInfo> FindProcesses(AppInfo app, bool fresh = false)
        {
            List<ProcessInfo> found = new List<ProcessInfo>();
            if (app == null) return found;
            if (fresh) RefreshProcessSnapshot(true);
            HashSet<string> candidates = new HashSet<string>(app.ExeNames, StringComparer.OrdinalIgnoreCase);
            string install = string.IsNullOrEmpty(app.InstallLocation)
                ? "" : Path.GetFullPath(app.InstallLocation).TrimEnd('\\') + "\\";
            string compactName = Compact(app.Name);
            List<ProcessSnapshotEntry> snapshot;
            lock (SnapshotLock) snapshot = _procSnapshot;

            foreach (ProcessSnapshotEntry e in snapshot)
            {
                try
                {
                    bool match = candidates.Contains(e.Exe);
                    if (!string.IsNullOrEmpty(e.Path) && candidates.Contains(Path.GetFileName(e.Path))) match = true;
                    if (!string.IsNullOrEmpty(install) && !string.IsNullOrEmpty(e.Path) &&
                        e.Path.StartsWith(install, StringComparison.OrdinalIgnoreCase)) match = true;
                    if (!match && !string.IsNullOrEmpty(e.Path) && e.Product.Length >= 4 &&
                        (Compact(e.Product) == compactName ||
                         (app.Name.Length >= 5 && e.Product.IndexOf(app.Name, StringComparison.OrdinalIgnoreCase) >= 0)))
                        match = true;
                    if (!match) continue;

                    ProcessInfo info = new ProcessInfo();
                    info.Id = e.Id;
                    info.Name = e.Exe;
                    info.Path = e.Path;
                    found.Add(info);
                }
                catch { /* skip malformed entry */ }
            }
            return found.OrderBy(x => x.Name, StringComparer.OrdinalIgnoreCase).ToList();
        }

        public static int StopProcesses(IEnumerable<ProcessInfo> processes, Action<string> log)
        {
            int stopped = 0;
            foreach (ProcessInfo pi in processes)
            {
                if (pi == null) continue;
                string bare = (pi.Name ?? "").Replace(".exe", "");
                if (CriticalProcesses.Contains(bare) || CriticalProcesses.Contains(pi.Name))
                {
                    if (log != null) log("SKIPPED (critical process): " + pi.Name);
                    continue;
                }
                // Ask nicely first if the process has a window.
                try
                {
                    Process p = Process.GetProcessById(pi.Id);
                    if (p.MainWindowHandle != IntPtr.Zero)
                    {
                        p.CloseMainWindow();
                        if (p.WaitForExit(1500))
                        {
                            stopped++;
                            if (log != null) log("Closed " + pi.Name + " (PID " + pi.Id + ") gracefully.");
                            continue;
                        }
                    }
                }
                catch { }

                bool killed = false;
                try
                {
                    // taskkill /T also terminates child processes spawned by the app.
                    ProcessStartInfo psi = new ProcessStartInfo("taskkill", "/F /T /PID " + pi.Id);
                    psi.CreateNoWindow = true;
                    psi.UseShellExecute = false;
                    psi.RedirectStandardOutput = true;
                    using (Process killer = Process.Start(psi))
                    {
                        string output = killer.StandardOutput.ReadToEnd();
                        killer.WaitForExit(8000);
                        killed = killer.ExitCode == 0;
                        if (!killed && log != null && !string.IsNullOrWhiteSpace(output))
                            log("taskkill: " + output.Trim());
                    }
                }
                catch { }

                if (!killed)
                {
                    try
                    {
                        Process p = Process.GetProcessById(pi.Id);
                        p.Kill();
                        p.WaitForExit(3000);
                        killed = true;
                    }
                    catch { }
                }

                if (killed)
                {
                    stopped++;
                    if (log != null) log("Force stopped " + pi.Name + " (PID " + pi.Id + ").");
                }
                else if (log != null)
                {
                    log("Could not stop " + pi.Name + " (PID " + pi.Id + ") - access denied or already exited.");
                }
            }
            return stopped;
        }

        public static DeleteResult DeletePaths(IEnumerable<string> paths, Action<string> log, Action<string> progress)
        {
            return DeletePathsCore(paths, false, null, log, progress);
        }

        private static DeleteResult DeletePathsCore(IEnumerable<string> paths, bool allowInstall,
                                                    AppInfo app, Action<string> log, Action<string> progress)
        {
            DeleteResult result = new DeleteResult();
            HashSet<string> unique = new HashSet<string>(paths.Where(p => !string.IsNullOrEmpty(p)),
                                                         StringComparer.OrdinalIgnoreCase);
            // Subpaths of an already selected root are redundant.
            List<string> ordered = unique.OrderBy(p => p.Length).ToList();
            List<string> roots = new List<string>();
            foreach (string p in ordered)
            {
                if (!roots.Any(r => p.StartsWith(r.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase)))
                    roots.Add(p);
            }

            foreach (string path in roots)
            {
                if (progress != null) progress(path);
                bool allowed = allowInstall ? IsSafeToUninstallDirectory(path, app) : IsSafeToDeleteForApp(path, app);
                if (!allowed)
                {
                    result.Failed.Add(path + " (blocked by safety policy)");
                    if (log != null) log("SKIPPED (unsafe): " + path);
                    continue;
                }
                try
                {
                    if (File.Exists(path))
                    {
                        long len = SafeFileLength(path);
                        File.Delete(path);
                        result.Bytes += len;
                        result.Files++;
                        result.Processed.Add(path);
                        if (log != null) log("Deleted file: " + path);
                    }
                    else if (Directory.Exists(path))
                    {
                        DeleteDirectoryRecursive(path, result, log);
                        result.Processed.Add(path);
                    }
                }
                catch (Exception ex)
                {
                    result.Failed.Add(path + " (" + ex.Message + ")");
                    if (log != null) log("FAILED: " + path + " - " + ex.Message);
                }
            }
            return result;
        }

        private static void DeleteDirectoryRecursive(string dir, DeleteResult result, Action<string> log)
        {
            string[] files;
            string[] dirs;
            try
            {
                files = Directory.GetFiles(dir);
                dirs = Directory.GetDirectories(dir);
            }
            catch (Exception ex)
            {
                result.Failed.Add(dir + " (" + ex.Message + ")");
                if (log != null) log("FAILED: " + dir + " - " + ex.Message);
                return;
            }

            foreach (string file in files)
            {
                try
                {
                    long len = SafeFileLength(file);
                    FileAttributes attr = File.GetAttributes(file);
                    if ((attr & FileAttributes.ReadOnly) != 0) File.SetAttributes(file, attr & ~FileAttributes.ReadOnly);
                    File.Delete(file);
                    result.Bytes += len;
                    result.Files++;
                }
                catch (Exception ex)
                {
                    result.Failed.Add(file + " (" + ex.Message + ")");
                    if (log != null) log("FAILED (in use?): " + file);
                }
            }

            foreach (string sub in dirs)
            {
                try
                {
                    FileAttributes attr = File.GetAttributes(sub);
                    if ((attr & FileAttributes.ReparsePoint) != 0)
                    {
                        result.Failed.Add(sub + " (link skipped)");
                        continue;
                    }
                    if ((attr & FileAttributes.ReadOnly) != 0) File.SetAttributes(sub, attr & ~FileAttributes.ReadOnly);
                }
                catch { continue; }
                DeleteDirectoryRecursive(sub, result, log);
            }

            try
            {
                Directory.Delete(dir, false);
                result.Directories++;
            }
            catch (Exception ex)
            {
                result.Failed.Add(dir + " (" + ex.Message + ")");
                if (log != null) log("FAILED: " + dir + " - " + ex.Message);
            }
        }

        /// <summary>Install folder candidates for Force Uninstall, derived from registry metadata.</summary>
        public static List<string> GetUninstallTargets(AppInfo app)
        {
            List<string> targets = new List<string>();
            if (app == null) return targets;
            AddUninstallCandidate(targets, app, app.InstallLocation);

            if (!string.IsNullOrEmpty(app.DisplayIcon))
            {
                string icon = app.DisplayIcon.Split(',')[0].Trim().Trim('"');
                if (icon.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) && File.Exists(icon))
                    AddUninstallCandidate(targets, app, Path.GetDirectoryName(icon));
            }

            string uninstaller = ExtractUninstallerPath(app.UninstallString);
            if (!string.IsNullOrEmpty(uninstaller) && File.Exists(uninstaller))
                AddUninstallCandidate(targets, app, Path.GetDirectoryName(uninstaller));

            return targets.Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        }

        private static void AddUninstallCandidate(List<string> targets, AppInfo app, string path)
        {
            if (string.IsNullOrWhiteSpace(path)) return;
            if (!IsSafeToUninstallDirectory(path, app)) return;
            string full = Path.GetFullPath(path).TrimEnd('\\', '/');
            if (!targets.Any(t => t.Equals(full, StringComparison.OrdinalIgnoreCase)))
                targets.Add(full);
        }

        private static Match MatchUninstaller(string uninstallString)
        {
            if (string.IsNullOrWhiteSpace(uninstallString)) return Match.Empty;
            Match m = Regex.Match(uninstallString, "\"([^\"]+\\.exe)\"");
            if (!m.Success) m = Regex.Match(uninstallString, @"^([A-Za-z]:\\[^ ""]+\.exe)");
            return m;
        }

        private static string ExtractUninstallerPath(string uninstallString)
        {
            Match m = MatchUninstaller(uninstallString);
            return m.Success ? m.Groups[1].Value.Trim() : "";
        }

        /// <summary>Silent uninstall command line, if the app exposes an official uninstaller.</summary>
        public static string GetUninstallCommand(AppInfo app)
        {
            if (app == null) return "";
            // Prefer the publisher-provided quiet command when available.
            string quiet = (app.QuietUninstallString ?? "").Trim();
            string u = quiet.Length > 0 ? quiet : (app.UninstallString ?? "").Trim();
            if (u.Length == 0) return "";

            Match guid = Regex.Match(u, @"\{[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}\}");
            if (guid.Success && (quiet.Length > 0 ||
                                 u.IndexOf("msiexec", StringComparison.OrdinalIgnoreCase) >= 0 ||
                                 u.Trim().StartsWith("{")))
                return "MsiExec.exe /X" + guid.Value + " /quiet /norestart";

            if (quiet.Length > 0) return u;

            Match m = MatchUninstaller(u);
            if (!m.Success) return "";
            string exe = m.Groups[1].Value.Trim();
            string args = u.Substring(m.Index + m.Length).Trim();
            if (args.Length == 0)
            {
                string file = Path.GetFileName(exe);
                if (file.StartsWith("unins", StringComparison.OrdinalIgnoreCase))
                    args = "/VERYSILENT /SUPPRESSMSGBOXES /NORESTART";
                else
                    args = "/S";
            }
            return "\"" + exe + "\" " + args;
        }

        /// <summary>Registry uninstall key description for the confirmation dialog.</summary>
        public static string GetUninstallRegistryDescription(AppInfo app)
        {
            if (app == null) return "";
            if (app.Source == "UWP / MSIX")
                return "UWP / MSIX package: " + (app.PackageFamilyName ?? app.DisplayName);
            if (app.RegistryEntries.Count > 0)
                return string.Join("  |  ", app.RegistryEntries.Select(e =>
                    (e.HiveLocalMachine ? "HKLM" : "HKCU") + "\\" + e.SubKey).ToArray());
            if (string.IsNullOrEmpty(app.RegistryKeyPath)) return "";
            string hive = app.RegistryIsHKLM ||
                          (app.Source.StartsWith("HKLM", StringComparison.OrdinalIgnoreCase))
                ? "HKLM" : "HKCU";
            return hive + "\\" + app.RegistryKeyPath;
        }

        private static bool TrySplitCommand(string command, out string exe, out string args)
        {
            exe = "";
            args = "";
            if (string.IsNullOrWhiteSpace(command)) return false;
            string s = command.Trim();
            if (s.StartsWith("\""))
            {
                int end = s.IndexOf('"', 1);
                if (end < 2) return false;
                exe = s.Substring(1, end - 1);
                args = s.Substring(end + 1).Trim();
            }
            else
            {
                int sp = s.IndexOf(' ');
                exe = sp < 0 ? s : s.Substring(0, sp);
                args = sp < 0 ? "" : s.Substring(sp + 1).Trim();
            }
            return exe.Length > 0;
        }

        private static bool RunSilentProcess(string exe, string args, int timeoutMs, Action<string> log)
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo(exe, args);
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.WindowStyle = ProcessWindowStyle.Hidden;
                using (Process p = Process.Start(psi))
                {
                    if (!p.WaitForExit(timeoutMs))
                    {
                        try { p.Kill(); }
                        catch { }
                        if (log != null) log("Uninstaller timed out after " + (timeoutMs / 1000) + "s: " + exe);
                        return false;
                    }
                    if (log != null) log("Uninstaller exited with code " + p.ExitCode + ": " + exe);
                    return p.ExitCode == 0;
                }
            }
            catch (Exception ex)
            {
                if (log != null) log("Could not run uninstaller (" + exe + "): " + ex.Message);
                return false;
            }
        }

        private static bool RemoveUninstallRegistryKey(AppInfo app, Action<string> log)
        {
            if (app == null) return true;
            List<RegistryEntry> entries = app.RegistryEntries.Count > 0
                ? app.RegistryEntries
                : (string.IsNullOrEmpty(app.RegistryKeyPath)
                    ? new List<RegistryEntry>()
                    : new List<RegistryEntry> { new RegistryEntry
                    {
                        HiveLocalMachine = app.RegistryIsHKLM || app.Source.StartsWith("HKLM", StringComparison.OrdinalIgnoreCase),
                        View64 = app.Registry64BitView || Environment.Is64BitOperatingSystem,
                        SubKey = app.RegistryKeyPath,
                        Source = app.Source
                    } });
            if (entries.Count == 0) return true;

            bool allOk = true;
            foreach (RegistryEntry entry in entries)
            {
                try
                {
                    RegistryHive hive = entry.HiveLocalMachine ? RegistryHive.LocalMachine : RegistryHive.CurrentUser;
                    RegistryView view = !Environment.Is64BitOperatingSystem
                        ? RegistryView.Default
                        : (entry.View64 ? RegistryView.Registry64 : RegistryView.Registry32);
                    using (RegistryKey baseKey = RegistryKey.OpenBaseKey(hive, view))
                        baseKey.DeleteSubKeyTree(entry.SubKey, false);
                    if (log != null) log("Removed uninstall registry entry: " +
                        (entry.HiveLocalMachine ? "HKLM" : "HKCU") + "\\" + entry.SubKey);
                }
                catch (Exception ex)
                {
                    allOk = false;
                    if (log != null) log("Registry cleanup failed (" +
                        (entry.HiveLocalMachine ? "HKLM" : "HKCU") + "\\" + entry.SubKey + "): " + ex.Message);
                }
            }
            return allOk;
        }

        /// <summary>
        /// Force Uninstall: stop processes, run the official silent uninstaller if present,
        /// remove leftover install files, clean data/cache and remove the uninstall registry entry.
        /// </summary>
        public static UninstallResult ForceUninstall(AppInfo app, List<ProcessInfo> procs, Action<string> log)
        {
            UninstallResult result = new UninstallResult();
            if (app == null || IsSelfApp(app)) return result;

            if (procs == null) procs = FindProcesses(app);
            if (procs.Count > 0)
            {
                int stopped = StopProcesses(procs, log);
                if (log != null) log("Processes stopped: " + stopped);
                System.Threading.Thread.Sleep(400);
            }

            if (app.Source == "UWP / MSIX" && !string.IsNullOrEmpty(app.PackageFamilyName))
            {
                string family = app.PackageFamilyName.Replace("'", "''");
                string script = "Get-AppxPackage | Where-Object { $_.PackageFamilyName -eq '" + family +
                                "' } | Remove-AppxPackage";
                result.UninstallerCommand = "Remove-AppxPackage (" + app.PackageFamilyName + ")";
                result.UninstallerAttempted = true;
                result.UninstallerSucceeded = RunSilentProcess(
                    "powershell.exe",
                    "-NoProfile -NonInteractive -ExecutionPolicy Bypass -Command \"" + script + "\"",
                    90000, log);
                if (!result.UninstallerSucceeded)
                    result.Failed.Add("UWP package removal did not complete; use Windows Settings > Apps.");

                string pkgDir = Path.Combine(LocalAppData, "Packages", app.PackageFamilyName);
                if (IsSafeUwpPath(pkgDir, app))
                {
                    DeleteResult dr = DeletePathsCore(new List<string> { pkgDir }, false, app, log, null);
                    result.DataResult = dr;
                    result.RemovedFolders.AddRange(dr.Processed);
                    result.Failed.AddRange(dr.Failed);
                    if (log != null) log("UWP package folder cleaned: " + Engine.FormatBytes(dr.Bytes) +
                                         " (" + dr.Files + " files, " + dr.Failed.Count + " skipped)");
                }
                return result;
            }

            string command = GetUninstallCommand(app);
            result.UninstallerCommand = command;
            string exe, args;
            if (!string.IsNullOrEmpty(command) && TrySplitCommand(command, out exe, out args))
            {
                result.UninstallerAttempted = true;
                result.UninstallerSucceeded = RunSilentProcess(exe, args, 120000, log);
                if (!result.UninstallerSucceeded)
                {
                    result.Failed.Add("Official uninstaller did not finish; force-removing remaining files.");
                    if (log != null) log("Continuing with forced removal of remaining files.");
                }
                System.Threading.Thread.Sleep(400);
            }

            List<string> folders = GetUninstallTargets(app);
            if (folders.Count > 0)
            {
                DeleteResult fr = DeletePathsCore(folders, true, app, log, null);
                result.RemovedFolders.AddRange(fr.Processed);
                result.Failed.AddRange(fr.Failed);
                if (log != null) log("Install folders removed: " + fr.Processed.Count +
                                     " (" + Engine.FormatBytes(fr.Bytes) + ", " + fr.Failed.Count + " skipped)");
            }

            List<string> data = app.DataDirs.Concat(app.CacheDirs).ToList();
            if (data.Count > 0)
            {
                result.DataResult = DeletePaths(data, log, null);
                result.Failed.AddRange(result.DataResult.Failed);
                if (log != null) log("Data and cache cleared: " + Engine.FormatBytes(result.DataResult.Bytes) +
                                     " (" + result.DataResult.Files + " files, " +
                                     result.DataResult.Failed.Count + " skipped)");
            }

            result.RegistryRemoved = RemoveUninstallRegistryKey(app, log);
            if (!result.RegistryRemoved && !string.IsNullOrEmpty(app.RegistryKeyPath))
                result.Failed.Add("Uninstall registry entry could not be removed: " + GetUninstallRegistryDescription(app));
            return result;
        }

        public static string FormatBytes(long bytes)
        {
            if (bytes < 1024) return bytes + " B";
            double d = bytes;
            string[] units = new string[] { "KB", "MB", "GB", "TB" };
            int i = -1;
            do { d /= 1024.0; i++; } while (d >= 1024 && i < units.Length - 1);
            return d.ToString("0.##") + " " + units[i];
        }
    }
}
