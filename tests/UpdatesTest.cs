using System;
using System.IO;

class UpdatesTest {
    static string release;
    static int downloads;
    static bool corrupt;

    static void Get(string url, Stream target, long limit) {
        if (release == null) throw new IOException("offline");
        bool meta = url.EndsWith("/releases/latest/download/Kadercheck.update");
        if (!meta) {
            if (!url.EndsWith("/releases/download/v" + release + "/Kadercheck-Setup.exe"))
                throw new Exception("unexpected URL");
            downloads++;
        }
        byte[] bytes = File.ReadAllBytes(meta ? release : "setup");
        if (!meta && corrupt) bytes[0] ^= 1;
        target.Write(bytes, 0, bytes.Length);
    }

    static void Require(bool ok) {
        if (!ok) throw new Exception("failed at " + release + ", downloads " + downloads);
    }

    static void Reject() {
        try { Updates.Check("cache", Get); }
        catch (Exception) { Require(!File.Exists("cache/Kadercheck-Setup.exe")); return; }
        throw new Exception("accepted invalid update");
    }

    static void Main() {
        Reject();
        foreach (var v in new[]{"1.0.9", "1.1.0"}) {
            release = v;
            Require(Updates.Check("cache", Get) == null && downloads == 0);
        }
        release = "fake";
        File.WriteAllText(release, File.ReadAllText("1.10.0").Replace("1.10.0","9.99.0"));
        Reject();
        Require(downloads == 0);
        release = "1.10.0";
        corrupt = true;
        Reject();
        corrupt = false;
        Require(Updates.Check("cache", Get).ToString() == release && downloads == 2);
        release = null;
        Require(Updates.Check("cache", Get).ToString() == "1.10.0" && downloads == 2);
        File.AppendAllText("cache/Kadercheck-Setup.exe", "damage");
        Reject();
        Require(!File.Exists("cache/Kadercheck-Setup.exe.part"));
    }
}
