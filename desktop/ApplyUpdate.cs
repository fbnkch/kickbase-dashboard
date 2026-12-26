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
        if (args.Length != 1 || !int.TryParse(args[0], out pid) || pid <= 0) return 2;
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
                File.Delete(Path.Combine(Updates.Cache, "failed"));
                return 0;
            } catch (Exception) {
                try { File.WriteAllText(Path.Combine(Updates.Cache, "failed"), "1"); } catch (IOException) {}
                return 1;
            }
        }
    }
}
