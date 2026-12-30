using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using System.Windows.Forms;

namespace AppCleaner
{
    internal static class Program
    {
        [DllImport("kernel32.dll")]
        private static extern bool AttachConsole(int dwProcessId);

        [DllImport("kernel32.dll")]
        private static extern bool AllocConsole();

        [DllImport("kernel32.dll")]
        private static extern bool FreeConsole();

        [DllImport("kernel32.dll")]
        private static extern IntPtr GetStdHandle(int nStdHandle);

        [DllImport("kernel32.dll")]
        private static extern bool GetConsoleMode(IntPtr hConsoleHandle, out int lpMode);

        private const int ATTACH_PARENT_PROCESS = -1;
        private const int STD_OUTPUT_HANDLE = -11;
        private const int STD_ERROR_HANDLE = -12;

        private static void LogFatal(object sender, Exception ex)
        {
            try
            {
                string file = Path.Combine(Path.GetDirectoryName(Application.ExecutablePath), "AppCleaner-error.log");
                File.AppendAllText(file, DateTime.Now.ToString("s") + "  " + ex + Environment.NewLine + Environment.NewLine);
            }
            catch { }
        }

        private static bool IsAdministrator()
        {
            try
            {
                WindowsIdentity id = WindowsIdentity.GetCurrent();
                return new WindowsPrincipal(id).IsInRole(WindowsBuiltInRole.Administrator);
            }
            catch { return false; }
        }

        [STAThread]
        private static int Main(string[] args)
        {
            // The manifest requests requireAdministrator; re-elevate defensively if launched without it.
            if (!IsAdministrator())
            {
                try
                {
                    ProcessStartInfo psi = new ProcessStartInfo(Application.ExecutablePath);
                    psi.UseShellExecute = true;
                    psi.Verb = "runas";
                    if (args.Length > 0)
                        psi.Arguments = string.Join(" ", args.Select(QuoteArgument).ToArray());
                    Process.Start(psi);
                    return 0;
                }
                catch (Exception ex)
                {
                    try { Console.Error.WriteLine("Administrator permission is required to run AppCleaner: " + ex.Message); }
                    catch { }
                    return 1;
                }
            }

            AppDomain.CurrentDomain.UnhandledException += delegate(object s, UnhandledExceptionEventArgs e)
            {
                LogFatal(s, e.ExceptionObject as Exception ?? new Exception("Unknown fatal error"));
            };
            Application.ThreadException += delegate(object s, System.Threading.ThreadExceptionEventArgs e)
            {
                LogFatal(s, e.Exception);
            };

            if (args.Length == 0)
            {
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new MainForm());
                return 0;
            }

            bool hasConsole = false;
            IntPtr outHandle = GetStdHandle(STD_OUTPUT_HANDLE);
            IntPtr errHandle = GetStdHandle(STD_ERROR_HANDLE);
            int mode;
            bool redirected = outHandle != IntPtr.Zero && outHandle != new IntPtr(-1) &&
                              !GetConsoleMode(outHandle, out mode);

            if (redirected)
            {
                // GUI-subsystem exe launched with redirected stdout/stderr (pipes, files):
                // write directly to the inherited standard handles instead of attaching a console.
                Console.SetOut(new StreamWriter(Console.OpenStandardOutput(), Console.OutputEncoding) { AutoFlush = true });
                if (errHandle != IntPtr.Zero && errHandle != new IntPtr(-1) && !GetConsoleMode(errHandle, out mode))
                    Console.SetError(new StreamWriter(Console.OpenStandardError(), Console.OutputEncoding) { AutoFlush = true });
            }
            else
            {
                hasConsole = AttachConsole(ATTACH_PARENT_PROCESS);
                if (!hasConsole) hasConsole = AllocConsole();
            }
            try
            {
                return RunCli(args);
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine("Error: " + ex.Message);
                return 2;
            }
            finally
            {
                Console.Out.Flush();
                Console.Error.Flush();
                if (hasConsole) FreeConsole();
            }
        }

        private static string QuoteArgument(string arg)
        {
            if (string.IsNullOrEmpty(arg)) return "\"\"";
            if (!arg.Any(c => c == ' ' || c == '"' || c == '\t')) return arg;
            StringBuilder sb = new StringBuilder("\"");
            int backslashes = 0;
            foreach (char c in arg)
            {
                if (c == '\\') { backslashes++; continue; }
                if (c == '"')
                {
                    sb.Append('\\', backslashes * 2 + 1);
                    sb.Append('"');
                }
                else
                {
                    sb.Append('\\', backslashes);
                    sb.Append(c);
                }
                backslashes = 0;
            }
            sb.Append('\\', backslashes * 2);
            sb.Append('"');
            return sb.ToString();
        }

        private static int RunCli(string[] args)
        {
            if (args.Any(a => a == "--help" || a == "-h" || a == "/?"))
            {
                PrintHelp();
                return 0;
            }

            if (args.Any(a => a.Equals("--elevate", StringComparison.OrdinalIgnoreCase)))
            {
                Console.WriteLine("Already running with Administrator permission.");
                return 0;
            }

            string command = null;
            List<string> targets = new List<string>();
            bool yes = args.Any(a => a == "--yes" || a == "-y");
            string filter = null;

            for (int i = 0; i < args.Length; i++)
            {
                string a = args[i];
                if (a == "--yes" || a == "-y") continue;
                if (a == "--filter" && i + 1 < args.Length) { filter = args[++i]; continue; }
                if (a.StartsWith("--filter=", StringComparison.OrdinalIgnoreCase))
                { filter = a.Substring("--filter=".Length); continue; }

                string[] cmds = new string[] { "--list", "--info", "--paths", "--stop", "--cache", "--data", "--all", "--uninstall" };
                if (cmds.Contains(a, StringComparer.OrdinalIgnoreCase))
                {
                    command = a.ToLowerInvariant();
                    continue;
                }
                if (a.StartsWith("--"))
                {
                    Console.Error.WriteLine("Unknown option: " + a);
                    PrintHelp();
                    return 1;
                }
                targets.Add(a);
            }

            if (command == null)
            {
                PrintHelp();
                return 1;
            }

            List<AppInfo> apps = Engine.DiscoverApps();

            if (command == "--list")
            {
                IEnumerable<AppInfo> shown = apps;
                if (!string.IsNullOrEmpty(filter))
                    shown = apps.Where(x => x.Name.IndexOf(filter, StringComparison.OrdinalIgnoreCase) >= 0);
                Console.WriteLine("Installed applications (" + shown.Count() + "):");
                Console.WriteLine(new string('-', 96));
                Console.WriteLine("{0,-46} {1,-14} {2,-14} {3}", "Name", "Version", "Source", "Data+Cache");
                Console.WriteLine(new string('-', 96));
                foreach (AppInfo app in shown)
                {
                    Console.WriteLine("{0,-46} {1,-14} {2,-14} {3}",
                        Truncate(app.DisplayName, 45),
                        Truncate(string.IsNullOrEmpty(app.Version) ? "-" : app.Version, 13),
                        Truncate(app.Source, 13),
                        Engine.FormatBytes(app.EstimatedSize));
                }
                return 0;
            }

            if (targets.Count == 0)
            {
                Console.Error.WriteLine("Please specify one or more application names.");
                return 1;
            }

            int failed = 0;
            foreach (string target in targets)
            {
                AppInfo app;
                try { app = ResolveApp(apps, target); }
                catch (Exception ex) { Console.Error.WriteLine(ex.Message); failed++; continue; }

                if (command == "--paths")
                {
                    Console.WriteLine("App: " + app.DisplayName);
                    if (!string.IsNullOrEmpty(app.InstallLocation))
                        Console.WriteLine("  Install: " + app.InstallLocation);
                    Console.WriteLine("  Data (" + app.DataDirs.Count + "):");
                    foreach (string d in app.DataDirs) Console.WriteLine("    " + d);
                    Console.WriteLine("  Cache (" + app.CacheDirs.Count + "):");
                    foreach (string c in app.CacheDirs) Console.WriteLine("    " + c);
                    List<string> folders = Engine.GetUninstallTargets(app);
                    Console.WriteLine("  Install folders (" + folders.Count + "):");
                    foreach (string f in folders) Console.WriteLine("    " + f);
                    Console.WriteLine("  Total size: " + Engine.FormatBytes(app.EstimatedSize));
                    continue;
                }

                if (command == "--info")
                {
                    Console.WriteLine("App: " + app.DisplayName);
                    Console.WriteLine("  Version:    " + (app.Version ?? ""));
                    Console.WriteLine("  Publisher:  " + (app.Publisher ?? ""));
                    Console.WriteLine("  Source:     " + (app.Source ?? ""));
                    Console.WriteLine("  Install:    " + (app.InstallLocation ?? ""));
                    Console.WriteLine("  Exe names:  " + string.Join(", ", app.ExeNames));
                    List<ProcessInfo> procs = Engine.FindProcesses(app, true);
                    Console.WriteLine("  Running:    " + (procs.Count == 0 ? "none" :
                        string.Join(", ", procs.Select(p => p.Name + "(" + p.Id + ")"))));
                    Console.WriteLine("  Data (" + app.DataDirs.Count + "):");
                    foreach (string d in app.DataDirs) Console.WriteLine("    " + d);
                    Console.WriteLine("  Cache (" + app.CacheDirs.Count + "):");
                    foreach (string c in app.CacheDirs) Console.WriteLine("    " + c);
                    Console.WriteLine("  Total size: " + Engine.FormatBytes(app.EstimatedSize));
                    Console.WriteLine("  Uninstaller: " + (Engine.GetUninstallCommand(app) ?? ""));
                    Console.WriteLine("  Registry: " + (Engine.GetUninstallRegistryDescription(app) ?? ""));
                    Console.WriteLine("  Install folders: " + string.Join(", ", Engine.GetUninstallTargets(app)));
                    continue;
                }

                if (command == "--uninstall")
                {
                    Console.WriteLine("WARNING: Force Uninstall permanently removes the application,");
                    Console.WriteLine("         its install folder, registry entry and all saved data.");
                    Console.WriteLine("Target: " + app.DisplayName);
                    if (!yes)
                    {
                        Console.Error.WriteLine("Add --yes to confirm destructive operations.");
                        return 1;
                    }
                    List<ProcessInfo> procs = Engine.FindProcesses(app, true);
                    UninstallResult r = Engine.ForceUninstall(app, procs, s => Console.WriteLine("  " + s));
                    if (!string.IsNullOrEmpty(r.UninstallerCommand))
                        Console.WriteLine("  Official uninstaller: " + r.UninstallerCommand +
                                          (r.UninstallerAttempted ? (r.UninstallerSucceeded ? " (succeeded)" : " (did not complete)") : " (detected only)"));
                    Console.WriteLine("  Install folders removed: " + r.RemovedFolders.Count);
                    foreach (string folder in r.RemovedFolders) Console.WriteLine("    - " + folder);
                    Console.WriteLine("  Data and cache cleared: " + Engine.FormatBytes(r.DataResult.Bytes) +
                                      " (" + r.DataResult.Files + " files, " + r.DataResult.Failed.Count + " failed)");
                    Console.WriteLine("  Registry entry removed: " + (r.RegistryRemoved ? "yes" : "no"));
                    foreach (string f in r.Failed) Console.WriteLine("    ! " + f);
                    continue;
                }

                bool doStop = command == "--stop" || command == "--all";
                bool doCache = command == "--cache" || command == "--data" || command == "--all";
                bool doData = command == "--data" || command == "--all";

                Console.WriteLine("Target: " + app.DisplayName);
                if (!yes)
                {
                    Console.Error.WriteLine("Add --yes to confirm destructive operations.");
                    return 1;
                }

                if (doStop)
                {
                    List<ProcessInfo> procs = Engine.FindProcesses(app, true);
                    int n = Engine.StopProcesses(procs, s => Console.WriteLine("  " + s));
                    Console.WriteLine("  Processes stopped: " + n);
                }
                if (doCache)
                {
                    DeleteResult r = Engine.DeletePaths(app.CacheDirs, null, null);
                    Console.WriteLine("  Cache cleared: " + Engine.FormatBytes(r.Bytes) +
                                      " (" + r.Files + " files, " + r.Directories + " folders, " + r.Failed.Count + " failed)");
                    foreach (string f in r.Failed) Console.WriteLine("    ! " + f);
                }
                if (doData)
                {
                    List<string> paths = app.DataDirs.Concat(app.CacheDirs).ToList();
                    DeleteResult r = Engine.DeletePaths(paths, null, null);
                    Console.WriteLine("  Data cleared: " + Engine.FormatBytes(r.Bytes) +
                                      " (" + r.Files + " files, " + r.Directories + " folders, " + r.Failed.Count + " failed)");
                    foreach (string f in r.Failed) Console.WriteLine("    ! " + f);
                }
            }
            return failed == 0 ? 0 : 1;
        }

        private static AppInfo ResolveApp(List<AppInfo> apps, string target)
        {
            string t = Engine.Compact(target);
            AppInfo exact = apps.FirstOrDefault(a => Engine.Compact(a.Name) == t);
            if (exact != null) return exact;

            List<AppInfo> matches = apps
                .Where(a => Engine.Compact(a.Name).Contains(t) ||
                            (a.ExeNames.Any(e => Engine.Compact(Path.GetFileNameWithoutExtension(e)) == t)))
                .ToList();
            if (matches.Count == 1) return matches[0];
            if (matches.Count == 0) throw new Exception("No installed app matches: " + target);
            throw new Exception("Ambiguous name '" + target + "'. Matches: " +
                                string.Join(", ", matches.Take(12).Select(m => m.DisplayName)));
        }

        private static string Truncate(string s, int max)
        {
            if (s == null) return "";
            return s.Length <= max ? s : s.Substring(0, max - 1) + "\u2026";
        }

        private static void PrintHelp()
        {
            Console.WriteLine("AppCleaner Portable - Installed App Manager (32-bit & 64-bit Windows)");
            Console.WriteLine("Requires Administrator permission (UAC prompt on launch).");
            Console.WriteLine();
            Console.WriteLine("Usage:");
            Console.WriteLine("  AppCleaner.exe                             Launch graphical interface");
            Console.WriteLine("  AppCleaner.exe --list [--filter TEXT]      List installed applications");
            Console.WriteLine("  AppCleaner.exe --info \"App Name\"          Show details, processes and paths");
            Console.WriteLine("  AppCleaner.exe --paths \"App Name\"         Show data, cache and install folders");
            Console.WriteLine("  AppCleaner.exe --stop \"App Name\" [--yes]    Force stop all processes of app");
            Console.WriteLine("  AppCleaner.exe --cache \"App Name\" [--yes]   Clear cache folders of app");
            Console.WriteLine("  AppCleaner.exe --data \"App Name\" [--yes]    Clear all data and cache of app");
            Console.WriteLine("  AppCleaner.exe --all \"App Name\" [--yes]     Force stop + clear data + clear cache");
            Console.WriteLine("  AppCleaner.exe --uninstall \"App Name\" [--yes]  Force uninstall app + data");
            Console.WriteLine();
            Console.WriteLine("Multiple app names can be passed in one command: --cache \"Chrome\" \"Discord\" --yes");
            Console.WriteLine("--yes is required to confirm destructive operations from the command line.");
        }
    }
}
