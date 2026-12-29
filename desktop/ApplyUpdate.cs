using System;
using System.Diagnostics;
using System.IO;
using System.Threading;

internal static class ApplyUpdate
{
    static Version InstalledVersion()
    {
        var info = FileVersionInfo.GetVersionInfo(Updates.Installed);
        return new Version(info.FileMajorPart, info.FileMinorPart, info.FileBuildPart);
    }

    static int Main(string[] args)
    {
        int pid;
        bool restart = args.Length == 2 && args[1] == "--restart";
        if ((args.Length != 1 && !restart) || !int.TryParse(args[0], out pid) || pid <= 0) return 2;
        int result = Install(pid);
        // Setup keeps the previous version on failure, so the app reopens either way.
        if (restart && result != 3 && result != 4)
            using (Process.Start(new ProcessStartInfo(Updates.Installed) {
                UseShellExecute = false, WorkingDirectory = Path.GetDirectoryName(Updates.Installed)
            })) {}
        return result;
    }

    static int Install(int pid)
    {
        bool first;
        using (var guard = new Mutex(true, @"Local\KadercheckUpdate", out first)) {
            if (!first) return 3;
            try {
                try {
                    using (var parent = Process.GetProcessById(pid))
                        if (!parent.WaitForExit(60000)) throw new TimeoutException();
                } catch (ArgumentException) { /* Already closed. */ }
                Mutex app;
                if (Mutex.TryOpenExisting(@"Local\KadercheckDesktop", out app)) {
                    app.Dispose();
                    return 4;
                }
                var update = Updates.Read(Updates.Cache);
                if (update.Target <= InstalledVersion()) return 5;
                var exe = Path.Combine(Updates.Cache, Updates.Setup);
                using (var file = File.Open(exe, FileMode.Open, FileAccess.Read, FileShare.Read)) {
                    update.Verify(file);
                    using (var setup = Process.Start(new ProcessStartInfo(exe, "/S") {
                        UseShellExecute = false, WorkingDirectory = Updates.Cache, CreateNoWindow = true
                    })) {
                        setup.WaitForExit();
                        if (setup.ExitCode != 0 || InstalledVersion() != update.Target)
                            throw new IOException("Setup fehlgeschlagen.");
                    }
                }
                File.Delete(Updates.Failed);
                return 0;
            } catch (Exception) {
                try { File.WriteAllText(Updates.Failed, "1"); } catch (IOException) {}
                return 1;
            }
        }
    }
}
