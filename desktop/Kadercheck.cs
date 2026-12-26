using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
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
    readonly ToolStrip bar = new ToolStrip();
    readonly ToolStripButton back = new ToolStripButton("Zurück");
    readonly ToolStripButton next = new ToolStripButton("Vor");
    readonly ToolStripButton refresh = new ToolStripButton("Aktualisieren");
    readonly ToolStripLabel status = new ToolStripLabel();
    readonly ToolStripButton version = new ToolStripButton("v" + ReleaseInfo.Version);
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
                    try { Updates.Handoff(); }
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
        BackColor = Color.FromArgb(20,20,22);
        ForeColor = Color.White;
        Font = new Font("Segoe UI", 10);
        if (testing) { ShowInTaskbar = false; Opacity = 0; }
        bar.GripStyle = ToolStripGripStyle.Hidden;
        bar.Renderer = new DarkRenderer();
        bar.BackColor = Color.FromArgb(31,31,34);
        bar.ForeColor = ForeColor;
        bar.Font = new Font("Segoe UI", 9);
        bar.Padding = new Padding(8,3,8,3);
        bar.Items.AddRange(new ToolStripItem[]{back,next,refresh,status});
        foreach (var button in new[]{back,next,refresh}) {
            button.Padding = new Padding(7,4,7,4);
            button.Enabled = false;
        }
        refresh.Alignment = ToolStripItemAlignment.Right;
        if (!testing && !offline && String.Equals(Application.ExecutablePath, Updates.Installed, StringComparison.OrdinalIgnoreCase)) {
            bar.Items.Add(version);
            version.Alignment = ToolStripItemAlignment.Right;
            version.ToolTipText = "Nach Programmupdates suchen";
            version.AccessibleName = version.ToolTipText;
            version.Click += async delegate { await CheckVersion(true); };
            Shown += async delegate { await CheckVersion(false); };
        }
        refresh.ForeColor = Color.FromArgb(32,220,136);
        status.ForeColor = Color.FromArgb(200,201,206);
        status.Margin = new Padding(15,0,0,0);
        back.Click += delegate { if (web.CanGoBack) web.GoBack(); };
        next.Click += delegate { if (web.CanGoForward) web.GoForward(); };
        refresh.Click += async delegate { await UpdateData(); };
        landing.Text = "Kadercheck wird geöffnet …";
        landing.TextAlign = ContentAlignment.MiddleCenter;
        landing.Dock = DockStyle.Fill;
        web.Dock = DockStyle.Fill;
        web.DefaultBackgroundColor = BackColor;
        Controls.Add(web);
        Controls.Add(landing);
        Controls.Add(bar);
        landing.BringToFront();
        bar.BringToFront();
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
                status.Text = "Gespeicherter Stand";
                if (!offline) await UpdateData();
                else refresh.Enabled = true;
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
            MessageBox.Show("Schließe Kadercheck nach dem Datenabgleich. Das Update wird dann automatisch installiert.", Text);
            return;
        }
        checking = true;
        try {
            var target = await Task.Run(() => Updates.Check(Updates.Cache, Updates.Download));
            if (IsDisposed) return;
            if (target != null) {
                applyOnExit = true;
                version.Text = "v" + target + " beim Schließen";
                version.ForeColor = refresh.ForeColor;
                version.ToolTipText = File.Exists(Path.Combine(Updates.Cache, "failed"))
                    ? "Letzte Installation fehlgeschlagen. Kadercheck versucht es beim Schließen erneut."
                    : "Update geprüft. Nach dem Datenabgleich schließen, um es zu installieren.";
            } else if (manual) MessageBox.Show("Du hast die aktuelle Version.", Text);
        } catch (Exception) {
            if (IsDisposed) return;
            version.ToolTipText = "Updateprüfung fehlgeschlagen. Erneut versuchen";
            if (manual) MessageBox.Show("Das Update konnte nicht geladen oder geprüft werden. Deine Version bleibt erhalten.", Text);
        } finally { checking = false; }
    }

    sealed class DarkRenderer : ToolStripProfessionalRenderer
    {
        protected override void OnRenderToolStripBorder(ToolStripRenderEventArgs e) { }
        protected override void OnRenderButtonBackground(ToolStripItemRenderEventArgs e) {
            if (e.Item.Selected || e.Item.Pressed)
                using (var brush = new SolidBrush(Color.FromArgb(57,58,62))) e.Graphics.FillRectangle(brush, new Rectangle(Point.Empty, e.Item.Size));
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
        core.Settings.IsWebMessageEnabled = false;
        core.Settings.AreDevToolsEnabled = false;
        core.Settings.IsStatusBarEnabled = false;
        core.Settings.IsPasswordAutosaveEnabled = false;
        core.Settings.IsGeneralAutofillEnabled = false;
        await core.AddScriptToExecuteOnDocumentCreatedAsync(
            "addEventListener('input',()=>{window.kcEditing=true},true);");
        core.PermissionRequested += delegate(object sender, CoreWebView2PermissionRequestedEventArgs e) {
            e.State = CoreWebView2PermissionState.Deny;
        };
        core.NavigationStarting += delegate(object sender, CoreWebView2NavigationStartingEventArgs e) {
            Uri target;
            if (Uri.TryCreate(e.Uri, UriKind.Absolute, out target) && target.IsFile &&
                String.Equals(target.LocalPath, entry.LocalPath, StringComparison.OrdinalIgnoreCase)) return;
            e.Cancel = true;
            if (e.IsUserInitiated) External(e.Uri);
        };
        core.NewWindowRequested += delegate(object sender, CoreWebView2NewWindowRequestedEventArgs e) {
            e.Handled = true;
            if (e.IsUserInitiated) External(e.Uri);
        };
        core.HistoryChanged += delegate { back.Enabled = web.CanGoBack; next.Enabled = web.CanGoForward; };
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
    }

    Task<int> Worker(bool league, bool check)
    {
        var rt = Path.Combine(Install, "runtime");
        var exe = Path.Combine(rt, league ? "node.exe" : @"python\python.exe");
        var args = league ? @"scripts\league-browser.cjs" : "-X utf8 \""+Path.Combine(rt, "python", "runner.py")+"\"";
        args += check ? " --check --offline-test" : league ? "" : " --launch";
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
            "Boolean(window.kcEditing || document.querySelector('dialog[open]') || document.querySelector('#planApply:not([hidden])'))") == "true";
    }

    async Task UpdateData()
    {
        if (running) return;
        running = true;
        refresh.Enabled = false;
        try {
            if (pendingReload) {
                await Navigate();
                pendingReload = false;
                refresh.Text = "Aktualisieren";
                status.Text = "Daten geladen";
                return;
            }
            status.Text = "Lade Daten. Bei Bedarf im Kickbase-Fenster anmelden.";
            var publicFile = Path.Combine(folder, "daily.local.js");
            var firstLaunch = !personal && new FileInfo(publicFile).Length < 64;
            var data = Worker(false,false);
            var leagues = Worker(true,false);
            if (firstLaunch) {
                // Prices arrive before the full news and lineup refresh.
                while (!data.IsCompleted && !leagues.IsCompleted && new FileInfo(publicFile).Length < 64) {
                    await Task.WhenAny(data, leagues, Task.Delay(750));
                    if (IsDisposed) return;
                }
                if (!data.IsCompleted && !leagues.IsCompleted && !await Editing()) await Navigate();
            }
            await Task.WhenAny(data, leagues);
            if (IsDisposed) return;
            status.Text = leagues.IsCompleted ? "Lade News und Spielplan …" : "Warte auf Kickbase …";
            if (!personal && (!data.IsCompleted || !leagues.IsCompleted) && !await Editing()) await Navigate();
            await Task.WhenAll(data, leagues);
            if (IsDisposed) return;
            if (await Editing()) {
                pendingReload = true;
                refresh.Text = "Stand laden";
                status.Text = "Prüfung beendet. Lade den Stand nach deiner Eingabe.";
                return;
            }
            await Navigate();
            status.Text = data.Result != 0 || leagues.Result != 0
                ? "Abgleich unvollständig. Details im Datencheck." : "Aktualisiert um " + DateTime.Now.ToString("HH:mm") + " Uhr";
        } catch (Exception ex) {
            if (IsDisposed) return;
            status.Text = "Aktualisierung fehlgeschlagen";
            MessageBox.Show(ex.Message, Text);
        } finally {
            running = false;
            if (!IsDisposed) refresh.Enabled = true;
        }
    }

    async Task Check()
    {
        await Navigate();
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
