using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;

internal sealed class Updates
{
    internal const string Setup = "Kadercheck-Setup.exe";
    internal const string Helper = "Kadercheck.Update.exe";
    const string Manifest = "Kadercheck.update";
    const string Base = "https://github.com/" + ReleaseInfo.Repository + "/releases/";
    const int MaxMetadata = 4096;
    internal static readonly Version Current = new Version(ReleaseInfo.Version);
    internal static readonly string Cache = Path.Combine(Environment.GetFolderPath(
        Environment.SpecialFolder.LocalApplicationData), "Kadercheck", "Updates");
    internal static readonly string Failed = Path.Combine(Cache, "failed");
    internal static readonly string Installed = Path.Combine(Environment.GetFolderPath(
        Environment.SpecialFolder.LocalApplicationData), "Programs", "Kadercheck", "Kadercheck.exe");

    internal readonly Version Target;
    readonly long size;
    readonly string sha256;

    Updates(byte[] raw)
    {
        if (raw.Length > MaxMetadata || Array.Exists(raw, b => b > 127)) throw new InvalidDataException();
        var rows = Encoding.ASCII.GetString(raw).Split('\n');
        if (rows.Length != 6 || rows[5] != "" || rows[0] != "Kadercheck-Windows-x64/1")
            throw new InvalidDataException();
        var message = Encoding.ASCII.GetBytes(String.Join("\n", rows, 0, 4) + "\n");
        using (var rsa = new RSACryptoServiceProvider()) {
            rsa.PersistKeyInCsp = false;
            rsa.ImportParameters(new RSAParameters {
                Modulus = Convert.FromBase64String(ReleaseInfo.Modulus),
                Exponent = Convert.FromBase64String(ReleaseInfo.Exponent)
            });
            if (!rsa.VerifyData(message, "SHA256", Convert.FromBase64String(rows[4])))
                throw new CryptographicException("Ungültige Update-Signatur.");
        }
        Target = new Version(rows[1]);
        if (Target.Revision != -1 || Target.Build < 0 || Target.ToString() != rows[1] ||
            !long.TryParse(rows[2], out size) || size <= 0 || size > 200L * 1024 * 1024 ||
            !Regex.IsMatch(rows[3], "^[0-9a-f]{64}$")) throw new InvalidDataException();
        sha256 = rows[3];
    }

    internal static Updates Read(string folder)
    {
        string path = Path.Combine(folder, Manifest);
        if (new FileInfo(path).Length > MaxMetadata) throw new InvalidDataException();
        return new Updates(File.ReadAllBytes(path));
    }

    internal void Verify(Stream file)
    {
        if (file.Length != size) throw new InvalidDataException();
        using (var hash = SHA256.Create()) {
            if (BitConverter.ToString(hash.ComputeHash(file)).Replace("-", "").ToLowerInvariant() != sha256)
                throw new InvalidDataException("Die Prüfsumme des Setups stimmt nicht.");
        }
    }

    internal static Version Check(string folder, Action<string, Stream, long> get)
    {
        Directory.CreateDirectory(folder);
        string setup = Path.Combine(folder, Setup), part = setup + ".part";
        string meta = Path.Combine(folder, Manifest);
        File.Delete(part);
        if (File.Exists(meta) && File.Exists(setup)) {
            try {
                var cached = Read(folder);
                if (cached.Target > Current) {
                    using (var file = File.OpenRead(setup)) cached.Verify(file);
                    return cached.Target;
                }
            } catch (Exception) { /* Discard an incomplete or damaged download. */ }
        }
        File.Delete(setup);
        File.Delete(meta);
        byte[] raw;
        using (var buffer = new MemoryStream()) {
            get(Base + "latest/download/" + Manifest, buffer, MaxMetadata);
            raw = buffer.ToArray();
        }
        var update = new Updates(raw);
        if (update.Target <= Current) return null;
        try {
            using (var file = new FileStream(part, FileMode.CreateNew, FileAccess.ReadWrite, FileShare.None)) {
                get(Base + "download/v" + update.Target + "/" + Setup, file, update.size);
                file.Position = 0;
                update.Verify(file);
            }
            File.WriteAllBytes(meta, raw);
            File.Move(part, setup);
            return update.Target;
        } finally { File.Delete(part); }
    }

    internal static void Download(string url, Stream target, long limit)
    {
        ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
        var uri = new Uri(url);
        for (int i = 0; i < 6; i++) {
            if (uri.Scheme != "https" || !uri.IsDefaultPort || uri.UserInfo != "" ||
                (uri.Host != "github.com" && uri.Host != "release-assets.githubusercontent.com" &&
                 uri.Host != "objects.githubusercontent.com" && uri.Host != "github-releases.githubusercontent.com"))
                throw new InvalidDataException();
            var req = (HttpWebRequest)WebRequest.Create(uri);
            req.UserAgent = "Kadercheck/" + ReleaseInfo.Version;
            req.AllowAutoRedirect = false;
            req.Timeout = req.ReadWriteTimeout = 20000;
            using (var res = (HttpWebResponse)req.GetResponse()) {
                if ((int)res.StatusCode >= 300 && (int)res.StatusCode < 400) {
                    uri = new Uri(uri, res.Headers["Location"]);
                    continue;
                }
                if (res.StatusCode != HttpStatusCode.OK || res.ContentLength > limit)
                    throw new InvalidDataException();
                using (var stream = res.GetResponseStream()) {
                    int n;
                    var buffer = new byte[65536];
                    while ((n = stream.Read(buffer, 0, buffer.Length)) > 0) {
                        if ((limit -= n) < 0) throw new InvalidDataException();
                        target.Write(buffer, 0, n);
                    }
                }
                return;
            }
        }
        throw new IOException("Zu viele Weiterleitungen.");
    }

    internal static void Handoff(bool restart)
    {
        string helper = Path.Combine(Cache, Helper);
        File.Copy(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, Helper), helper, true);
        using (Process.Start(new ProcessStartInfo(helper, Process.GetCurrentProcess().Id + (restart ? " --restart" : "")) {
            UseShellExecute = false, WorkingDirectory = Cache, CreateNoWindow = true
        })) {}
    }
}
