using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Kadercheck")]
[assembly: AssemblyProduct("Kadercheck")]


internal sealed class Kadercheck : Form
{
    static readonly string Install = AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Home = Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA"), "Kadercheck", "Desktop");
    static readonly string Report = Path.Combine(Home, "self-test.txt");
    static readonly string Empty = "window.LeagueData={\"leagues\":[],\"actions\":[]};\n";
    static bool testing, projectCheck;
    static int result;
    readonly WebView2 web = new WebView2();
    bool fullscreen, canUpdate, syncError;
    Rectangle previousBounds;
    FormWindowState previousState;
    string status = "Gespeicherter Stand";
    string version = "v" + ReleaseInfo.Version + ", auf Updates prüfen";
    string update = "";
    bool restart, updateFailed;
    [DllImport("dwmapi.dll")]
    static extern int DwmSetWindowAttribute(IntPtr handle, int attribute, ref int value, int size);

    bool checking, applyOnExit;
    readonly Label landing = new Label();
    readonly string folder;
    readonly bool personal;
    readonly Uri entry;
    bool running, ready, pendingReload;

    [STAThread]
    static int Main(string[] args)
    {
        projectCheck = args.Contains("--check-project");
        testing = projectCheck || args.Contains("--self-test");
        Directory.CreateDirectory(Home);
        Mutex updating;
        if (!testing && Mutex.TryOpenExisting(@"Local\KadercheckUpdate", out updating)) {
            updating.Dispose();
            MessageBox.Show("Kadercheck installiert gerade ein Update. Öffne die App gleich noch einmal.", "Kadercheck");
            return 0;
        }
        bool first;
        using (var mutex = new Mutex(true, testing ? null : @"Local\KadercheckDesktop", out first))
        {
            if (!first) {
                MessageBox.Show("Kadercheck ist bereits geöffnet.", "Kadercheck");
                return 0;
            }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            try {
                var window = new Kadercheck(args.Contains("--offline"));
                Application.Run(window);
                if (window.applyOnExit && !window.running && result == 0) {
                    try { Updates.Handoff(window.restart); }
                    catch (Exception) { MessageBox.Show("Das Update wird beim nächsten Start erneut versucht.", "Kadercheck"); }
                }
            } catch (Exception ex) { Fail(ex); }
            return result;
        }
    }

    static void Fail(Exception ex)
    {
        result = 1;
        if (testing) File.WriteAllText(Report, ex.ToString());
        else MessageBox.Show("Kadercheck konnte nicht starten.\n\n" + ex.Message,
                             "Kadercheck", MessageBoxButtons.OK, MessageBoxIcon.Error);
    }

    static void Seed(string file, string text)
    {
        if (!File.Exists(file)) File.WriteAllText(file, text, new UTF8Encoding(false));
    }

    // Only the local owner's opt-in file can select an existing checkout.
    // The setup never reads, generates or distributes this setting.
    static string Prepare(bool useProject)
    {
        if (useProject) {
            var project = File.ReadAllText(Path.Combine(Home, "Projekt.txt")).Trim();
            if (!Path.IsPathRooted(project) || project.StartsWith(@"\\") ||
                !File.Exists(Path.Combine(project, "Kadercheck.cmd")) ||
                !File.Exists(Path.Combine(project, "leagues.local.js")) ||
                !File.Exists(Path.Combine(project, "index.html")))
                throw new IOException("Der persönliche Projektordner fehlt. Prüfe " + Path.Combine(Home, "Projekt.txt"));
            return Path.GetFullPath(project);
        }
        var root = Path.Combine(Home, "Daten");
        var template = Path.Combine(Install,"app");
        foreach (var source in Directory.GetFiles(template, "*", SearchOption.AllDirectories)) {
            var file = Path.Combine(root, source.Substring(template.Length + 1));
            Directory.CreateDirectory(Path.GetDirectoryName(file));
            File.Copy(source, file, true);
        }
        Seed(Path.Combine(root, "daily.local.js"), "const dailyData=null;\n");
        Seed(Path.Combine(root, "leagues.local.js"), Empty);
        return root;
    }

    Kadercheck(bool offline)
    {
        personal = projectCheck || (!testing && File.Exists(Path.Combine(Home, "Projekt.txt")));
        folder = Prepare(personal);
        entry = new Uri(Path.Combine(folder, "index.html"));
        Text = "Kadercheck";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleMode = AutoScaleMode.Dpi;
        MinimumSize = new Size(740, 540);
        var area = Screen.PrimaryScreen.WorkingArea;
        Size = new Size(Math.Min(area.Width - 40, 1540), Math.Min(area.Height - 40, 980));
        BackColor = Color.FromArgb(9,10,11);
        ForeColor = Color.White;
        Font = new Font("Segoe UI", 10);
        if (testing) { ShowInTaskbar = false; Opacity = 0; }
        HandleCreated += delegate {
            int dark = 1;
            if (DwmSetWindowAttribute(Handle,20,ref dark,4) != 0)
                DwmSetWindowAttribute(Handle,19,ref dark,4);
            int caption = 0x060505; // Windows 11: Titelleiste in der Farbe der Seitenleiste
            DwmSetWindowAttribute(Handle,35,ref caption,4);
        };
        canUpdate = !testing && !offline && String.Equals(Application.ExecutablePath, Updates.Installed, StringComparison.OrdinalIgnoreCase);
        if (canUpdate) Shown += async delegate { await CheckVersion(false); };
        landing.Text = "Kadercheck wird geöffnet …";
        landing.TextAlign = ContentAlignment.MiddleCenter;
        landing.Dock = DockStyle.Fill;
        web.Dock = DockStyle.Fill;
        web.DefaultBackgroundColor = BackColor;
        Controls.Add(web);
        Controls.Add(landing);
        landing.BringToFront();
        Shown += async delegate {
            try {
                await InitBrowser();
                if (testing) {
                    await Check();
                    File.WriteAllText(Report, "OK");
                    Close();
                    return;
                }
                // Never show a previous community account before a fresh login.
                if (!personal && !offline)
                    File.WriteAllText(Path.Combine(folder, "leagues.local.js"), Empty, new UTF8Encoding(false));
                await Navigate();
                if (!offline) await UpdateData("all",true);
            } catch (Exception ex) { Fail(ex); Close(); }
        };
        FormClosing += delegate(object sender, FormClosingEventArgs e) {
            if (running && e.CloseReason == CloseReason.UserClosing)
                e.Cancel = MessageBox.Show("Der Abgleich läuft noch. Fenster trotzdem schließen? Der laufende Abruf wird im Hintergrund beendet.",
                    Text, MessageBoxButtons.YesNo, MessageBoxIcon.Question) != DialogResult.Yes;
        };
    }

    async Task CheckVersion(bool manual)
    {
        if (checking) return;
        if (applyOnExit) {
            InstallUpdate();
            return;
        }
        checking = true;
        try {
            var target = await Task.Run(() => Updates.Check(Updates.Cache, Updates.Download));
            if (IsDisposed) return;
            if (target != null) {
                applyOnExit = true;
                update = target.ToString();
                updateFailed = File.Exists(Updates.Failed);
                version = "v" + target + " installieren";
                RenderState();
            } else if (manual) MessageBox.Show("Du hast die aktuelle Version.", Text);
        } catch (Exception) {
            if (IsDisposed) return;
            version = "Updateprüfung wiederholen";
            RenderState();
            if (manual) MessageBox.Show("Das Update konnte nicht geladen oder geprüft werden. Deine Version bleibt erhalten.", Text);
        } finally { checking = false; }
    }

    // A running sync still uses the bundled runtimes, so the update waits for it.
    void InstallUpdate()
    {
        if (!applyOnExit || restart) return;
        restart = true;
        RenderState();
        if (!running) Close();
    }

    void RenderState()
    {
        if (!ready || IsDisposed || web.IsDisposed) return;
        web.CoreWebView2.PostWebMessageAsJson(new JavaScriptSerializer().Serialize(new {
            version = canUpdate ? version : "", busy = running, pending = pendingReload,
            full = fullscreen, canBack = web.CanGoBack, canForward = web.CanGoForward,
            status = status, error = syncError,
            update = update, installing = restart, updateFailed = updateFailed
        }));
    }

    void ToggleFullscreen()
    {
        if (!fullscreen) {
            var screen = Screen.FromControl(this);
            previousState = WindowState;
            previousBounds = previousState == FormWindowState.Normal ? Bounds : RestoreBounds;
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = screen.Bounds;
        } else {
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = previousBounds;
            WindowState = previousState;
        }
        fullscreen = !fullscreen;
        RenderState();
    }

    protected override bool ProcessCmdKey(ref Message msg, Keys key)
    {
        if (key == Keys.F11 || (fullscreen && key == Keys.Escape && !web.ContainsFocus)) {
            ToggleFullscreen();
            return true;
        }
        return base.ProcessCmdKey(ref msg,key);
    }

    bool IsDashboard(string url)
    {
        Uri target;
        return Uri.TryCreate(url,UriKind.Absolute,out target) && target.IsFile && !target.IsUnc &&
            String.Equals(target.LocalPath,entry.LocalPath,StringComparison.OrdinalIgnoreCase);
    }

    async void Command(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (!ready || !IsDashboard(e.Source)) return;
        string command;
        try { command = e.TryGetWebMessageAsString(); }
        catch (ArgumentException) { return; }
        switch (command) {
            case "back": if (web.CanGoBack) web.GoBack(); break;
            case "next": if (web.CanGoForward) web.GoForward(); break;
            case "fullscreen": ToggleFullscreen(); break;
            case "exit": if (fullscreen) ToggleFullscreen(); break;
            case "version": if (canUpdate) await CheckVersion(true); break;
            case "install": InstallUpdate(); break;
            case "all": case "sources": case "leagues": case "apply":
                if (!testing) await UpdateData(command,false);
                break;
        }
    }

    async Task InitBrowser()
    {
        bool needRuntime = false;
        try {
            CoreWebView2Environment.GetAvailableBrowserVersionString(null);
        } catch (WebView2RuntimeNotFoundException) {
            if (testing || MessageBox.Show("Kadercheck braucht Microsoft WebView2. Jetzt von Microsoft installieren?",
                Text, MessageBoxButtons.YesNo) != DialogResult.Yes) throw;
            needRuntime = true;
        }
        if (needRuntime) await Task.Run((Action)InstallWebView);
        await CreateBrowser();
    }

    static void InstallWebView()
    {
        var bootstrap = new ProcessStartInfo(Path.Combine(Install, "runtime","webview-setup.exe"), "/silent /install");
        bootstrap.UseShellExecute = false;
        using (var p = Process.Start(bootstrap)) p.WaitForExit();
    }

    async Task CreateBrowser()
    {
        if (IsDisposed) {
            return;
        }
        var profile = testing ? "Pruefung" : personal ? "Projekt-WebView" : "WebView";
        var env = await CoreWebView2Environment.CreateAsync(null, Path.Combine(Home, profile), null);
        await web.EnsureCoreWebView2Async(env);
        var core = web.CoreWebView2;
        core.Settings.AreHostObjectsAllowed = false;
        core.Settings.IsWebMessageEnabled = true;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        core.WebMessageReceived += Command;
        core.PermissionRequested += delegate(object sender, CoreWebView2PermissionRequestedEventArgs e) {
            e.State = CoreWebView2PermissionState.Deny;
        };
        core.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e) {
            if (IsDashboard(e.Uri)) return;
            e.Cancel = true;
            if (e.IsUserInitiated) External(e.Uri);
        };
        core.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e) {
            e.Handled = true;
            if (e.IsUserInitiated) External(e.Uri);
        };
        core.HistoryChanged += delegate { RenderState(); };
    }

    static void External(string raw)
    {
        Uri uri;
        if (testing || !Uri.TryCreate(raw, UriKind.Absolute, out uri) || uri.Scheme != "https") return;
        try { Process.Start(new ProcessStartInfo(uri.AbsoluteUri) {UseShellExecute=true}); }
        catch (Exception ex) { MessageBox.Show(ex.Message, "Link öffnen"); }
    }

    async Task Navigate()
    {
        var complete = new TaskCompletionSource<bool>();
        EventHandler<CoreWebView2NavigationCompletedEventArgs> done = null;
        done = delegate(object sender, CoreWebView2NavigationCompletedEventArgs e) {
            web.CoreWebView2.NavigationCompleted -= done;
            complete.TrySetResult(e.IsSuccess);
        };
        web.CoreWebView2.NavigationCompleted += done;
        if (ready) web.Reload();
        else web.CoreWebView2.Navigate(entry.AbsoluteUri);
        if (await Task.WhenAny(complete.Task, Task.Delay(30000)) != complete.Task || !await complete.Task)
            throw new IOException("Die lokale Startseite konnte nicht geladen werden.");
        ready = true;
        landing.Hide();
        web.Focus();
        RenderState();
    }

    Task<int> Worker(bool league, bool check, bool launch = false)
    {
        var rt = Path.Combine(Install, "runtime");
        var exe = Path.Combine(rt, league ? "node.exe" : @"python\python.exe");
        var args = league ? @"scripts\league-browser.cjs" : "-X utf8 \""+Path.Combine(rt, "python", "runner.py")+"\"";
        args += check ? " --check --offline-test" : !league && launch ? " --launch" : "";
        var start = new ProcessStartInfo(exe, args) {
            UseShellExecute=false, CreateNoWindow=true, WorkingDirectory=folder,
            RedirectStandardOutput=true, RedirectStandardError=true
        };
        start.EnvironmentVariables["NODE_PATH"] = Path.Combine(rt, "node_modules");
        start.EnvironmentVariables["KADERCHECK_DESKTOP"] = "1";
        start.EnvironmentVariables["NODE_OPTIONS"] = "";
        return Task.Run(delegate {
            using (var p = new Process()) {
                p.StartInfo = start;
                p.OutputDataReceived += delegate {};
                p.ErrorDataReceived += delegate {};
                p.Start();
                p.BeginOutputReadLine();
                p.BeginErrorReadLine();
                p.WaitForExit();
                return p.ExitCode;
            }
        });
    }

    async Task<bool> Editing()
    {
        return await web.CoreWebView2.ExecuteScriptAsync(
            @"Boolean(document.querySelector('dialog[open],#planApply:not([hidden]),#dealAmount') ||
                document.activeElement.matches('textarea,input:not([type=button]):not([type=checkbox]),[contenteditable=true]'))") == "true";
    }

    async Task UpdateData(string mode, bool launch)
    {
        if (running || pendingReload != (mode == "apply")) return;
        running = true;
        RenderState();
        try {
            if (pendingReload) {
                if (await Editing()) {
                    status = "Bitte zuerst die Eingabe abschließen";
                    return;
                }
                await Navigate();
                pendingReload = false;
                status = syncError ? "Abgleich unvollständig" : "Stand geladen";
                return;
            }
            syncError = false;
            status = mode == "sources" ? "Lade Bundesliga-Daten …" : "Lade Kader und Transfers …";
            RenderState();
            var publicFile = Path.Combine(folder, "daily.local.js");
            var firstLaunch = launch && !personal && new FileInfo(publicFile).Length < 64;
            var data = mode == "leagues" ? Task.FromResult(0) : Worker(false,false,launch);
            var leagues = mode == "sources" ? Task.FromResult(0) : Worker(true,false);
            if (firstLaunch) {
                while (!data.IsCompleted && !leagues.IsCompleted && new FileInfo(publicFile).Length < 64) {
                    await Task.WhenAny(data, leagues, Task.Delay(750));
                    if (IsDisposed) return;
                }
                if (!data.IsCompleted && !leagues.IsCompleted && !await Editing()) await Navigate();
            }
            if (mode == "all") {
                await Task.WhenAny(data, leagues);
                if (IsDisposed) return;
                if (!data.IsCompleted || !leagues.IsCompleted) {
                    status = leagues.IsCompleted ? "Lade Bundesliga-Daten …" : "Warte auf Kickbase …";
                    RenderState();
                    if ((leagues.IsCompleted || firstLaunch) && !await Editing()) await Navigate();
                }
            }
            await Task.WhenAll(data, leagues);
            if (IsDisposed) return;
            syncError = data.Result != 0 || leagues.Result != 0;
            if (await Editing()) {
                pendingReload = true;
                status = "Neue Daten verfügbar";
                return;
            }
            await Navigate();
            status = syncError ? (leagues.Result != 0 ? "Liga-Abgleich unvollständig" : "Quellen im Datencheck prüfen")
                : (mode == "leagues" ? "Kader" : mode == "sources" ? "Bundesliga-Daten" : "Alle Daten") + " geladen, " + DateTime.Now.ToString("HH:mm") + " Uhr";
        } catch (Exception ex) {
            if (IsDisposed) return;
            syncError = true;
            status = "Aktualisierung fehlgeschlagen";
            MessageBox.Show(ex.Message, Text);
        } finally {
            running = false;
            RenderState();
            if (restart && !IsDisposed) Close();
        }
    }

    async Task CheckWindow()
    {
        if (web.Bounds != ClientRectangle ||
            await web.CoreWebView2.ExecuteScriptAsync(
                @"(()=>{const t=document.querySelector('#teamsTab'),r=t.getBoundingClientRect();
                    return !!document.querySelector('#desktopDock') && r.top>=0 &&
                    t.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))})()") != "true")
            throw new Exception("Die Navigation ist verdeckt.");
        foreach (var state in new[] { FormWindowState.Normal, FormWindowState.Maximized }) {
            WindowState = state;
            await Task.Delay(150);
            var prior = Bounds;
            var expected = Screen.FromControl(this).Bounds;
            await web.CoreWebView2.ExecuteScriptAsync("window.dispatchEvent(new KeyboardEvent('keydown',{key:'F11'}))");
            await Task.Delay(250);
            if (!fullscreen || FormBorderStyle != FormBorderStyle.None || Bounds != expected || web.Bounds != ClientRectangle)
                throw new Exception("Vollbild fehlerhaft: " + Bounds + " statt " + expected);
            var key = state == FormWindowState.Normal ? "F11" : "Escape";
            await web.CoreWebView2.ExecuteScriptAsync("window.dispatchEvent(new KeyboardEvent('keydown',{key:'"+key+"'}))");
            await Task.Delay(250);
            if (fullscreen || WindowState != state || prior != Bounds || web.Bounds != ClientRectangle)
                throw new Exception("Fenster nicht wiederhergestellt: " + Bounds + " statt " + prior);
        }
        await web.CoreWebView2.ExecuteScriptAsync("document.querySelector('#updates').open=true; document.body.dispatchEvent(new Event('input',{bubbles:true}))");
        if (await Editing()) throw new Exception("Eine abgeschlossene Eingabe blockiert die Aktualisierung.");
    }

    async Task Check()
    {
        await Navigate();
        await CheckWindow();
        var output = await web.CoreWebView2.ExecuteScriptAsync(
            @"(()=>{document.querySelector('#teamsTab').click(); document.querySelector('#teamLineups').click();
            const clubs=document.querySelectorAll('#lineupClub option').length;
            document.querySelector('#newsTab').click();
            return clubs===18&&!document.querySelector('#bundesligaNews').hidden&&!!document.querySelector('#planExport')})()");
        if (output != "true") throw new Exception("WebView2 hat das Dashboard nicht vollständig geladen: " + output);
        await Navigate();
        if (await web.CoreWebView2.ExecuteScriptAsync("!document.querySelector('#bundesligaNews').hidden") != "true")
            throw new Exception("Navigation ging beim Aktualisieren verloren.");
        if (await Worker(false,true) != 0) throw new Exception("Python-Datenprüfung fehlgeschlagen.");
        if (await Worker(true,true) != 0) throw new Exception("Liga-Browser-Test fehlgeschlagen.");
        var stopped = new TaskCompletionSource<bool>();
        var environment = web.CoreWebView2.Environment;
        environment.BrowserProcessExited += delegate { stopped.TrySetResult(true); };
        web.Dispose();
        await Task.WhenAny(stopped.Task,Task.Delay(5000));
    }
}
