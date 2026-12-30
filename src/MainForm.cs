using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Diagnostics;
using System.Drawing;
using System.Linq;
using System.Text;
using System.Windows.Forms;

namespace AppCleaner
{
    internal class MainForm : Form
    {
        private List<AppInfo> _apps = new List<AppInfo>();
        private readonly List<ListViewItem> _allItems = new List<ListViewItem>();
        private AppInfo _selected;
        private bool _busy;

        private SearchBox _search;
        private ToolButton _btnRefresh, _btnHelp;
        private CardHeader _appsHeader, _actionsHeader, _processHeader, _locationsHeader, _dataHeader, _cacheHeader;
        private ModernListView _list;
        private ModernListBox _lstProcesses, _lstData, _lstCache;
        private Label _lblAppName, _lblMeta, _lblInstall, _lblSizeChip, _lblProcChip, _lblNoProc;
        private ModernButton _btnStop, _btnCache, _btnData, _btnStopCache, _btnAll, _btnUninstall;
        private ToolButton _btnClearLog;
        private Label _lblStatus;
        private ProgressBar _progress;
        private ModernLogBox _log;
        private SplitContainer _mainSplit, _locSplit;
        private BackgroundWorker _scanWorker, _actionWorker;
        private bool _pendingRescan;
        private bool _rescanAfterScan;
        private System.Threading.Timer _procTimer;
        private Timer _uiProcTimer;
        private int _lastSnapshotVersion;
        private int _sortColumn = -1;
        private SortOrder _sortOrder = SortOrder.None;

        private enum ActionKind { Stop, Cache, Data, StopCache, All, Uninstall }

        private static Icon LoadAppIcon()
        {
            try { return Icon.ExtractAssociatedIcon(Application.ExecutablePath); }
            catch { return null; }
        }

        public MainForm()
        {
            AutoScaleMode = AutoScaleMode.Dpi;
            Icon = LoadAppIcon();
            Text = "AppCleaner Portable  \u2014  Installed App Manager (32/64-bit Windows)";
            float dpi = 1f;
            try { dpi = CreateGraphics().DpiX / 96f; }
            catch { }
            Rectangle area = Screen.PrimaryScreen.WorkingArea;
            int baseW = (int)Math.Min(1360, area.Width / dpi * 0.94);
            int baseH = (int)Math.Min(840, area.Height / dpi * 0.94);
            Size = new Size(Math.Max(1060, baseW), Math.Max(680, baseH));
            MinimumSize = new Size(1060, 680);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Theme.Bg;
            Font = Theme.Ui(Theme.BodySize);
            BuildUi();
            WireEvents();
            StartScan();
            // Keep the process snapshot fresh on a background thread; UI selection stays instant.
            _procTimer = new System.Threading.Timer(delegate
            {
                try { Engine.RefreshProcessSnapshot(); }
                catch { }
            }, null, 8000, 8000);
            _uiProcTimer = new Timer();
            _uiProcTimer.Interval = 8500;
            _uiProcTimer.Tick += delegate
            {
                if (_busy || _scanWorker.IsBusy || _selected == null) return;
                if (Engine.SnapshotVersion == _lastSnapshotVersion) return;
                _lastSnapshotVersion = Engine.SnapshotVersion;
                ShowDetails();
            };
            _uiProcTimer.Start();
            FormClosed += delegate
            {
                if (_procTimer != null) _procTimer.Dispose();
                if (_uiProcTimer != null) _uiProcTimer.Dispose();
            };
            // Scale all bounds from the 96-DPI design baseline on high-DPI displays.
            AutoScaleDimensions = new SizeF(96F, 96F);
        }

        private void BuildUi()
        {
            // ---------- Main split (Fill -> docked last) ----------
            _mainSplit = new SplitContainer();
            _mainSplit.Dock = DockStyle.Fill;
            _mainSplit.Orientation = Orientation.Vertical;
            _mainSplit.BackColor = Theme.Bg;
            _mainSplit.Padding = new Padding(12, 12, 8, 8);
            Shown += delegate
            {
                try
                {
                    int minLeft = (int)(320 * AutoScaleFactor.Width);
                    int minRight = (int)(560 * AutoScaleFactor.Width);
                    _mainSplit.Panel1MinSize = minLeft;
                    _mainSplit.Panel2MinSize = minRight;
                    _mainSplit.SplitterDistance = Math.Max(minLeft,
                        Math.Min(_mainSplit.Width - minRight, (int)(_mainSplit.Width * 0.38)));
                }
                catch { }
            };

            // Left card: installed applications
            CardPanel appsCard = new CardPanel();
            appsCard.Dock = DockStyle.Fill;
            _list = new ModernListView();
            _list.Dock = DockStyle.Fill;
            _list.AutoFillFirstColumn = false;
            _list.Columns.Add("Installed Application", 260);
            _list.Columns.Add("Version", 80);
            _list.Columns.Add("Size", 90, HorizontalAlignment.Right);
            _list.Resize += delegate
            {
                int w = _list.ClientSize.Width;
                int sizeCol = Math.Max(72, (int)(w * 0.18));
                int verCol = Math.Max(62, (int)(w * 0.16));
                int nameCol = Math.Max(160, w - sizeCol - verCol - 4);
                if (_list.Columns[1].Width != verCol) _list.Columns[1].Width = verCol;
                if (_list.Columns[2].Width != sizeCol) _list.Columns[2].Width = sizeCol;
                if (_list.Columns[0].Width != nameCol) _list.Columns[0].Width = nameCol;
            };
            _appsHeader = new CardHeader();
            _appsHeader.Title = "Installed Applications";
            _appsHeader.Badge = "0";
            _appsHeader.Dock = DockStyle.Top;
            appsCard.Controls.Add(_list);          // index 0 (Fill)
            appsCard.Controls.Add(_appsHeader);    // index 1 (Top)
            _mainSplit.Panel1.Controls.Add(appsCard);

            // Right panel: stacked detail cards
            Panel details = new Panel();
            details.Dock = DockStyle.Fill;
            details.BackColor = Theme.Bg;
            details.Padding = new Padding(8, 0, 4, 0);

            // 4. Locations card (Fill -> added first)
            CardPanel locationsCard = new CardPanel();
            locationsCard.Dock = DockStyle.Fill;
            _locSplit = new SplitContainer();
            _locSplit.Dock = DockStyle.Fill;
            _locSplit.Orientation = Orientation.Vertical;
            _locSplit.BackColor = Theme.Card;
            Shown += delegate
            {
                try
                {
                    _locSplit.Panel1MinSize = (int)(180 * AutoScaleFactor.Width);
                    _locSplit.SplitterDistance = Math.Max(_locSplit.Panel1MinSize, (int)(_locSplit.Width * 0.5));
                }
                catch { }
            };

            Panel dataHost = new Panel(); dataHost.Dock = DockStyle.Fill;
            _lstData = new ModernListBox();
            _lstData.Dock = DockStyle.Fill;
            _lstData.DotColor = Theme.Amber;
            _dataHeader = new CardHeader();
            _dataHeader.Title = "Data Folders";
            _dataHeader.Badge = "0";
            _dataHeader.BadgeBack = Theme.AmberSoft;
            _dataHeader.BadgeColor = Theme.Amber;
            _dataHeader.Height = 34;
            _dataHeader.Dock = DockStyle.Top;
            dataHost.Controls.Add(_lstData);
            dataHost.Controls.Add(_dataHeader);
            _locSplit.Panel1.Controls.Add(dataHost);

            Panel cacheHost = new Panel(); cacheHost.Dock = DockStyle.Fill;
            _lstCache = new ModernListBox();
            _lstCache.Dock = DockStyle.Fill;
            _lstCache.DotColor = Theme.Green;
            _cacheHeader = new CardHeader();
            _cacheHeader.Title = "Cache Folders";
            _cacheHeader.Badge = "0";
            _cacheHeader.BadgeBack = Theme.GreenSoft;
            _cacheHeader.BadgeColor = Theme.Green;
            _cacheHeader.Height = 34;
            _cacheHeader.Dock = DockStyle.Top;
            cacheHost.Controls.Add(_lstCache);
            cacheHost.Controls.Add(_cacheHeader);
            _locSplit.Panel2.Controls.Add(cacheHost);

            _locationsHeader = new CardHeader();
            _locationsHeader.Title = "Detected Locations";
            _locationsHeader.Dock = DockStyle.Top;
            locationsCard.Controls.Add(_locSplit);       // index 0 (Fill)
            locationsCard.Controls.Add(_locationsHeader); // index 1 (Top)

            // 3. Processes card (Top)
            CardPanel processesCard = new CardPanel();
            processesCard.Dock = DockStyle.Top;
            processesCard.Height = 118;
            _lstProcesses = new ModernListBox();
            _lstProcesses.Dock = DockStyle.Fill;
            _lstProcesses.DotColor = Theme.Red;
            _processHeader = new CardHeader();
            _processHeader.Title = "Running Processes";
            _processHeader.Badge = "0";
            _processHeader.BadgeBack = Theme.RedSoft;
            _processHeader.BadgeColor = Theme.Red;
            _processHeader.Dock = DockStyle.Top;
            _lblNoProc = new Label();
            _lblNoProc.Text = "No running processes detected for this app";
            _lblNoProc.ForeColor = Theme.Faint;
            _lblNoProc.Font = Theme.Ui(Theme.BodySize);
            _lblNoProc.Location = new Point(22, 72);
            _lblNoProc.Size = new Size(420, 24);
            _lblNoProc.Anchor = AnchorStyles.Top | AnchorStyles.Left;
            processesCard.Controls.Add(_lstProcesses);  // index 0 (Fill)
            processesCard.Controls.Add(_processHeader); // index 1 (Top)
            processesCard.Controls.Add(_lblNoProc);     // index 2 (placeholder)

            // 2. Actions card (Top)
            CardPanel actionsCard = new CardPanel();
            actionsCard.Dock = DockStyle.Top;
            actionsCard.Height = 196;

            TableLayoutPanel grid = new TableLayoutPanel();
            grid.Dock = DockStyle.Fill;
            grid.ColumnCount = 3;
            grid.RowCount = 2;
            grid.Padding = new Padding(12, 8, 12, 12);
            grid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 33.33f));
            grid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 33.33f));
            grid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 33.34f));
            grid.RowStyles.Add(new RowStyle(SizeType.Absolute, 64));
            grid.RowStyles.Add(new RowStyle(SizeType.Absolute, 64));

            _btnStop = MakeAction("Force Stop", "End all app processes", Theme.Red, Theme.RedSoft, IconKind.Stop);
            _btnCache = MakeAction("Clear Cache", "Temporary files only", Theme.Green, Theme.GreenSoft, IconKind.Cache);
            _btnData = MakeAction("Clear Data", "Settings and saved data", Theme.Amber, Theme.AmberSoft, IconKind.Data);
            _btnStopCache = MakeAction("Stop + Cache", "Release locks, clear cache", Theme.Indigo, Theme.IndigoSoft, IconKind.StopCache);
            _btnAll = MakeAction("Full Reset", "Stop + clear data and cache", Theme.Red, Theme.RedSoft, IconKind.Reset);
            _btnUninstall = MakeAction("Force Uninstall", "Remove app and all its data", Theme.Red, Theme.RedSoft, IconKind.Uninstall);
            _btnUninstall.Solid = true;
            grid.Controls.Add(_btnStop, 0, 0);
            grid.Controls.Add(_btnCache, 1, 0);
            grid.Controls.Add(_btnData, 2, 0);
            grid.Controls.Add(_btnStopCache, 0, 1);
            grid.Controls.Add(_btnAll, 1, 1);
            grid.Controls.Add(_btnUninstall, 2, 1);

            _actionsHeader = new CardHeader();
            _actionsHeader.Title = "Quick Actions";
            _actionsHeader.Badge = "Select an app";
            _actionsHeader.Dock = DockStyle.Top;
            actionsCard.Controls.Add(grid);            // index 0 (Fill)
            actionsCard.Controls.Add(_actionsHeader);  // index 1 (Top)

            // 1. Identity card (Top -> added last so it sits at the very top)
            CardPanel identityCard = new CardPanel();
            identityCard.Dock = DockStyle.Top;
            identityCard.Height = 118;
            TableLayoutPanel idTable = new TableLayoutPanel();
            idTable.Dock = DockStyle.Fill;
            idTable.ColumnCount = 1;
            idTable.RowCount = 4;
            idTable.Padding = new Padding(18, 8, 18, 8);
            idTable.RowStyles.Add(new RowStyle(SizeType.Absolute, 30));
            idTable.RowStyles.Add(new RowStyle(SizeType.Absolute, 21));
            idTable.RowStyles.Add(new RowStyle(SizeType.Absolute, 21));
            idTable.RowStyles.Add(new RowStyle(SizeType.Absolute, 26));

            _lblAppName = MakeLabel("Select an application", Theme.Ui(Theme.AppNameSize, FontStyle.Bold), Theme.Text);
            idTable.Controls.Add(_lblAppName, 0, 0);
            _lblMeta = MakeLabel("", Theme.Ui(Theme.BodySize), Theme.Muted);
            idTable.Controls.Add(_lblMeta, 0, 1);
            _lblInstall = MakeLabel("", Theme.Ui(Theme.SmallSize), Theme.Faint);
            idTable.Controls.Add(_lblInstall, 0, 2);

            FlowLayoutPanel chips = new FlowLayoutPanel();
            chips.Dock = DockStyle.Fill;
            chips.FlowDirection = FlowDirection.LeftToRight;
            chips.Margin = new Padding(0);
            _lblSizeChip = MakeChip("No app selected", Theme.Accent, Theme.AccentSoft, 170);
            _lblProcChip = MakeChip("0 running", Theme.Green, Theme.GreenSoft, 110);
            chips.Controls.Add(_lblSizeChip);
            chips.Controls.Add(_lblProcChip);
            idTable.Controls.Add(chips, 0, 3);
            identityCard.Controls.Add(idTable);

            // Right stacking order (Fill first, then bottom-to-top edges)
            details.Controls.Add(locationsCard);  // idx 0 Fill
            details.Controls.Add(processesCard);  // idx 1 Top
            details.Controls.Add(actionsCard);    // idx 2 Top
            details.Controls.Add(identityCard);   // idx 3 Top
            _mainSplit.Panel2.Controls.Add(details);

            // ---------- Footer (Bottom -> added before Top header) ----------
            Panel footer = new Panel();
            footer.Dock = DockStyle.Bottom;
            footer.Height = 142;
            footer.BackColor = Theme.Bg;
            footer.Padding = new Padding(12, 0, 12, 10);

            CardPanel footerCard = new CardPanel();
            footerCard.Dock = DockStyle.Fill;
            footerCard.Radius = 12;

            _log = new ModernLogBox();
            _log.Dock = DockStyle.Fill;
            Panel logHeader = new Panel();
            logHeader.Dock = DockStyle.Top;
            logHeader.Height = 32;
            logHeader.BackColor = Theme.Card;
            Label logTitle = MakeLabel("Activity Log", Theme.Ui(Theme.BodySize, FontStyle.Bold), Theme.Text);
            logTitle.Dock = DockStyle.Left;
            logTitle.Width = 140;
            logTitle.Padding = new Padding(4, 0, 0, 0);
            logHeader.Controls.Add(logTitle);
            _btnClearLog = new ToolButton();
            _btnClearLog.TextValue = "Clear";
            _btnClearLog.FlatText = true;
            _btnClearLog.Width = 72;
            _btnClearLog.Height = 26;
            _btnClearLog.Dock = DockStyle.Right;
            logHeader.Controls.Add(_btnClearLog);

            Panel statusBar = new Panel();
            statusBar.Dock = DockStyle.Bottom;
            statusBar.Height = 28;
            statusBar.BackColor = Theme.Card;
            _progress = new ProgressBar();
            _progress.Dock = DockStyle.Fill;
            _progress.Style = ProgressBarStyle.Continuous;
            _lblStatus = MakeLabel("Ready.", Theme.Ui(Theme.SmallSize), Theme.Muted);
            _lblStatus.Dock = DockStyle.Left;
            _lblStatus.Padding = new Padding(4, 0, 0, 0);
            statusBar.Resize += delegate
            {
                _lblStatus.Width = Math.Min(statusBar.Width - 40,
                    Math.Max(120, (int)(statusBar.Width * 0.62)));
            };
            statusBar.Controls.Add(_progress);   // idx 0 Fill
            statusBar.Controls.Add(_lblStatus);  // idx 1 Left
            Shown += delegate
            {
                _lblStatus.Width = Math.Min(statusBar.ClientSize.Width - 40,
                    Math.Max(120, (int)(statusBar.ClientSize.Width * 0.62)));
            };

            footerCard.Controls.Add(_log);        // idx 0 Fill
            footerCard.Controls.Add(logHeader);   // idx 1 Top
            footerCard.Controls.Add(statusBar);   // idx 2 Bottom
            footer.Controls.Add(footerCard);

            // ---------- Header (Top -> added last) ----------
            HeaderBar header = new HeaderBar();
            header.Dock = DockStyle.Top;
            header.Height = 68;

            Panel brand = new Panel();
            brand.Dock = DockStyle.Fill;
            brand.Margin = new Padding(0);

            Panel titles = new Panel();
            titles.Dock = DockStyle.Fill;
            Label tagline = MakeLabel("Installed App Manager  \u2022  Administrator Mode  \u2022  Portable 32/64-bit",
                Theme.Ui(Theme.SmallSize), Theme.Muted);
            tagline.Dock = DockStyle.Top;
            tagline.Height = 19;
            Label title = MakeLabel("AppCleaner", Theme.Ui(Theme.TitleSize, FontStyle.Bold), Theme.Text);
            title.Dock = DockStyle.Top;
            title.Height = 29;
            titles.Controls.Add(tagline); // bottom
            titles.Controls.Add(title);   // top

            PictureBox logo = new PictureBox();
            logo.Dock = DockStyle.Left;
            logo.Width = 52;
            logo.Padding = new Padding(0, 4, 12, 4);
            logo.SizeMode = PictureBoxSizeMode.Zoom;
            try
            {
                Icon ico = LoadAppIcon();
                if (ico != null)
                {
                    using (Icon sized = new Icon(ico, 40, 40))
                        logo.Image = sized.ToBitmap();
                    ico.Dispose();
                }
            }
            catch { }
            brand.Controls.Add(titles); // idx 0 (Fill)
            brand.Controls.Add(logo);   // idx 1 (Left)

            _search = new SearchBox();
            _search.Width = 270;
            _btnRefresh = MakeTool("Rescan", IconKind.Refresh, 110);
            _btnHelp = MakeTool("Help", IconKind.Help, 90);
            header.Setup(brand, new Control[] { _search, _btnRefresh, _btnHelp }, 8);
            Shown += delegate { _search.FocusInput(); };

            // Root z-order: Fill (idx 0), Bottom (idx 1), Top (idx 2)
            Controls.Add(_mainSplit);
            Controls.Add(footer);
            Controls.Add(header);
        }

        private static Label MakeLabel(string text, Font font, Color color)
        {
            Label l = new Label();
            l.Text = text;
            l.Font = font;
            l.ForeColor = color;
            l.Dock = DockStyle.Fill;
            l.TextAlign = ContentAlignment.MiddleLeft;
            l.AutoEllipsis = true;
            return l;
        }

        private static Label MakeChip(string text, Color color, Color back, int width)
        {
            Label l = new Label();
            l.Text = "  " + text + "  ";
            l.Font = Theme.Ui(Theme.SmallSize, FontStyle.Bold);
            l.ForeColor = color;
            l.BackColor = back;
            l.AutoSize = false;
            l.Width = width;
            l.Height = 24;
            l.Margin = new Padding(0, 0, 8, 0);
            l.TextAlign = ContentAlignment.MiddleCenter;
            return l;
        }

        private ModernButton MakeAction(string title, string sub, Color accent, Color soft, IconKind icon)
        {
            ModernButton b = new ModernButton();
            b.Text = title;
            b.SubText = sub;
            b.Accent = accent;
            b.SoftBack = soft;
            b.Icon = icon;
            b.Dock = DockStyle.Fill;
            b.Margin = new Padding(3, 2, 3, 2);
            b.Enabled = false;
            return b;
        }

        private ToolButton MakeTool(string label, IconKind icon, int width)
        {
            ToolButton b = new ToolButton();
            b.TextValue = label;
            b.Icon = icon;
            b.Width = width;
            return b;
        }

        private void WireEvents()
        {
            _search.QueryChanged += delegate { ApplyFilter(); };
            _btnRefresh.Clicked += delegate { StartScan(); };
            _btnHelp.Clicked += delegate
            {
                MessageBox.Show(this,
                    "Command-line usage (same portable exe):\n\n" +
                    "  AppCleaner.exe --list [--filter TEXT]\n" +
                    "  AppCleaner.exe --info \"App Name\"\n" +
                    "  AppCleaner.exe --paths \"App Name\"\n" +
                    "  AppCleaner.exe --stop \"App Name\" --yes\n" +
                    "  AppCleaner.exe --cache \"App Name\" --yes\n" +
                    "  AppCleaner.exe --data \"App Name\" --yes\n" +
                    "  AppCleaner.exe --all \"App Name\" --yes\n" +
                    "  AppCleaner.exe --uninstall \"App Name\" --yes\n\n" +
                    "--yes confirms destructive operations.\n" +
                    "AppCleaner requires Administrator permission on launch (UAC).\n" +
                    "The AnyCPU build runs natively on both 32-bit and 64-bit Windows.",
                    "Command Line Options", MessageBoxButtons.OK, MessageBoxIcon.Information);
            };
            _btnClearLog.Clicked += delegate { _log.Clear(); };
            _list.SelectedIndexChanged += delegate
            {
                if (_list.SelectedItems.Count == 0) _selected = null;
                else _selected = _list.SelectedItems[0].Tag as AppInfo;
                ShowDetails();
            };
            _list.ColumnClick += delegate(object s, ColumnClickEventArgs e)
            {
                if (_sortColumn == e.Column)
                    _sortOrder = _sortOrder == SortOrder.Ascending ? SortOrder.Descending : SortOrder.Ascending;
                else
                {
                    _sortColumn = e.Column;
                    _sortOrder = SortOrder.Ascending;
                }
                ApplySort();
            };
            _btnStop.Click += delegate { RequestAction(ActionKind.Stop); };
            _btnCache.Click += delegate { RequestAction(ActionKind.Cache); };
            _btnData.Click += delegate { RequestAction(ActionKind.Data); };
            _btnStopCache.Click += delegate { RequestAction(ActionKind.StopCache); };
            _btnAll.Click += delegate { RequestAction(ActionKind.All); };
            _btnUninstall.Click += delegate { RequestAction(ActionKind.Uninstall); };

            _scanWorker = new BackgroundWorker();
            _scanWorker.DoWork += delegate(object s, DoWorkEventArgs e) { e.Result = Engine.DiscoverApps(); };
            _scanWorker.RunWorkerCompleted += delegate(object s, RunWorkerCompletedEventArgs e)
            {
                if (e.Error != null)
                {
                    AppendLog("Scan failed: " + e.Error.Message, Theme.Red);
                    SetStatus("Scan failed.", false);
                    return;
                }
                _apps = (List<AppInfo>)e.Result;
                PopulateList();
                SetStatus("Found " + _apps.Count + " apps \u2014 select one to manage data, cache and processes.", false);
                AppendLog("Scan complete: " + _apps.Count + " installed applications found.", Theme.Green);
                if (_rescanAfterScan)
                {
                    _rescanAfterScan = false;
                    StartScan();
                }
            };

            _actionWorker = new BackgroundWorker();
            _actionWorker.WorkerReportsProgress = true;
            _actionWorker.DoWork += DoAction;
            _actionWorker.ProgressChanged += delegate(object s, ProgressChangedEventArgs e)
            {
                _progress.Value = Math.Max(0, Math.Min(100, e.ProgressPercentage));
                if (e.UserState is string) SetStatus((string)e.UserState, true);
            };
            _actionWorker.RunWorkerCompleted += delegate(object s, RunWorkerCompletedEventArgs e)
            {
                _busy = false;
                _progress.Value = 0;
                SetButtonsEnabled();
                if (e.Error != null)
                {
                    AppendLog("Error: " + e.Error.Message, Theme.Red);
                    SetStatus("Operation failed: " + e.Error.Message, false);
                }
                else
                {
                    AppendLog("Operation finished.", Theme.Green);
                    SetStatus("Done. Refreshing app list...", false);
                }
                if (_pendingRescan)
                {
                    _pendingRescan = false;
                    _selected = null;
                    ShowDetails();
                }
                // If a scan is already running, refresh again once it finishes.
                if (_scanWorker.IsBusy) _rescanAfterScan = true;
                else StartScan();
            };
        }

        private void StartScan()
        {
            if (_busy || _scanWorker.IsBusy) return;
            SetStatus("Scanning installed applications, processes and data folders...", true);
            _progress.Style = ProgressBarStyle.Marquee;
            _scanWorker.RunWorkerAsync();
        }

        private void PopulateList()
        {
            AppInfo previous = _selected;
            _list.BeginUpdate();
            _list.Items.Clear();
            _allItems.Clear();
            foreach (AppInfo app in _apps)
            {
                ListViewItem item = new ListViewItem(app.DisplayName);
                item.SubItems.Add(string.IsNullOrEmpty(app.Version) ? "-" : app.Version);
                item.SubItems.Add(Engine.FormatBytes(app.EstimatedSize));
                item.Tag = app;
                _allItems.Add(item);
            }
            _list.EndUpdate();
            _selected = previous;
            ApplyFilter();
            if (_list.Items.Count > 0 && _list.SelectedItems.Count == 0) _list.Items[0].Selected = true;
            ShowDetails();
        }

        private void ApplyFilter()
        {
            string query = (_search.Query ?? "").Trim();
            AppInfo previous = _selected;
            _list.BeginUpdate();
            _list.Items.Clear();
            foreach (ListViewItem item in _allItems)
            {
                AppInfo app = item.Tag as AppInfo;
                if (app == null) continue;
                bool visible = query.Length == 0 ||
                    app.Name.IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0 ||
                    (app.Publisher ?? "").IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0 ||
                    app.ExeNames.Any(e => e.IndexOf(query, StringComparison.OrdinalIgnoreCase) >= 0);
                if (visible) _list.Items.Add(item);
            }
            if (previous != null)
            {
                foreach (ListViewItem item in _list.Items)
                {
                    if (object.ReferenceEquals(item.Tag, previous)) { item.Selected = true; break; }
                }
            }
            if (_sortColumn >= 0 && _sortOrder != SortOrder.None) ApplySort();
            _list.EndUpdate();
            _appsHeader.Badge = _list.Items.Count.ToString();
        }

        private void ApplySort()
        {
            if (_sortColumn < 0 || _sortOrder == SortOrder.None) return;
            _list.ListViewItemSorter = new AppListComparer(_sortColumn, _sortOrder);
            _list.Sort();
        }

        private void ShowDetails()
        {
            AppInfo app = _selected;
            _lblAppName.Text = app == null ? "Select an application" : app.DisplayName;
            _lblMeta.Text = app == null ? "" :
                string.Join("  \u2022  ", new[] { app.Publisher, app.Version, app.Source }
                    .Where(s => !string.IsNullOrWhiteSpace(s)).ToArray());
            _lblInstall.Text = app == null || string.IsNullOrEmpty(app.InstallLocation)
                ? "" : "Installed at: " + app.InstallLocation;

            _lstProcesses.Items.Clear();
            _lstData.Items.Clear();
            _lstCache.Items.Clear();
            if (app == null)
            {
                _lblSizeChip.Text = "  No app selected  ";
                _lblProcChip.Text = "  0 running  ";
                _lblNoProc.Visible = false;
                _processHeader.Badge = "0";
                _dataHeader.Badge = "0";
                _cacheHeader.Badge = "0";
                _locationsHeader.Badge = "";
                _actionsHeader.Badge = "Select an app";
                SetButtonsEnabled();
                return;
            }

            List<ProcessInfo> procs = Engine.FindProcesses(app);
            foreach (ProcessInfo p in procs)
                _lstProcesses.Items.Add(p.Name + "  (PID " + p.Id + ")" +
                    (string.IsNullOrEmpty(p.Path) ? "" : "  -  " + p.Path));
            _lblNoProc.Visible = procs.Count == 0;
            _processHeader.Badge = procs.Count.ToString();
            _lblProcChip.Text = "  " + procs.Count + " running  ";
            _lblProcChip.ForeColor = procs.Count > 0 ? Theme.Red : Theme.Green;
            _lblProcChip.BackColor = procs.Count > 0 ? Theme.RedSoft : Theme.GreenSoft;

            foreach (string d in app.DataDirs) _lstData.Items.Add(d);
            foreach (string c in app.CacheDirs) _lstCache.Items.Add(c);
            _dataHeader.Badge = app.DataDirs.Count.ToString();
            _cacheHeader.Badge = app.CacheDirs.Count.ToString();
            _locationsHeader.Badge = Engine.FormatBytes(app.EstimatedSize);
            _lblSizeChip.Text = "  " + Engine.FormatBytes(app.EstimatedSize) + " data + cache  ";
            _actionsHeader.Badge = "Ready";
            SetButtonsEnabled();
        }

        private void SetButtonsEnabled()
        {
            bool on = _selected != null && !_busy;
            _btnStop.Enabled = on;
            _btnCache.Enabled = on;
            _btnData.Enabled = on;
            _btnStopCache.Enabled = on;
            _btnAll.Enabled = on;
            _btnUninstall.Enabled = on;
            _btnRefresh.Enabled = !_busy && !_scanWorker.IsBusy;
            _list.Enabled = !_busy;
            _search.Enabled = !_busy;
        }

        private void SetStatus(string text, bool working)
        {
            _lblStatus.Text = text;
            if (working && _progress.Style != ProgressBarStyle.Marquee)
                _progress.Style = ProgressBarStyle.Marquee;
            else if (!working && _progress.Style == ProgressBarStyle.Marquee)
                _progress.Style = ProgressBarStyle.Continuous;
        }

        private void AppendLog(string line, Color color)
        {
            _log.Append(line, color);
        }

        private void RequestAction(ActionKind kind)
        {
            if (_busy || _selected == null) return;
            AppInfo app = _selected;
            List<ProcessInfo> procs = Engine.FindProcesses(app);

            bool uninstall = kind == ActionKind.Uninstall;
            bool stop = kind == ActionKind.Stop || kind == ActionKind.StopCache ||
                        kind == ActionKind.All || uninstall;
            bool cache = kind == ActionKind.Cache || kind == ActionKind.StopCache ||
                         kind == ActionKind.Data || kind == ActionKind.All || uninstall;
            bool data = kind == ActionKind.Data || kind == ActionKind.All || uninstall;

            List<string> paths = new List<string>();
            if (cache) paths.AddRange(app.CacheDirs);
            if (data) paths.AddRange(app.DataDirs);

            List<string> extraLines = null;
            string ackText = null;
            string title;
            switch (kind)
            {
                case ActionKind.Stop: title = "Force Stop"; break;
                case ActionKind.Cache: title = "Clear Cache"; break;
                case ActionKind.Data: title = "Clear Data (includes cache)"; break;
                case ActionKind.StopCache: title = "Force Stop + Clear Cache"; break;
                case ActionKind.Uninstall:
                    title = "Force Uninstall";
                    extraLines = new List<string>();
                    string cmd = Engine.GetUninstallCommand(app);
                    if (!string.IsNullOrEmpty(cmd))
                    {
                        extraLines.Add("[ OFFICIAL UNINSTALLER (best effort) ]");
                        extraLines.Add("  " + cmd);
                    }
                    List<string> targets = Engine.GetUninstallTargets(app);
                    if (targets.Count > 0)
                    {
                        extraLines.Add("[ INSTALL FOLDERS TO REMOVE ]");
                        foreach (string t in targets) extraLines.Add("  " + t);
                    }
                    string reg = Engine.GetUninstallRegistryDescription(app);
                    if (!string.IsNullOrEmpty(reg))
                    {
                        extraLines.Add("[ REGISTRY / PACKAGE ENTRY ]");
                        extraLines.Add("  " + reg);
                    }
                    extraLines.Add("[ APP DATA AND CACHE ]");
                    extraLines.Add("  " + paths.Count + " folders");
                    ackText = "I understand this permanently uninstalls the app, deletes its install folder and all saved data.";
                    break;
                default: title = "Force Stop + Clear Data + Clear Cache"; break;
            }

            using (ConfirmForm confirm = new ConfirmForm(app.DisplayName, title, procs, paths,
                data || uninstall, extraLines, ackText))
            {
                if (confirm.ShowDialog(this) != DialogResult.OK) return;
            }

            _busy = true;
            _pendingRescan = uninstall;
            SetButtonsEnabled();
            _progress.Style = ProgressBarStyle.Continuous;
            _progress.Value = 0;
            AppendLog("=== " + title + " : " + app.DisplayName + " ===", Theme.Accent);
            SetStatus("Working on " + app.DisplayName + "...", true);
            _actionWorker.RunWorkerAsync(new object[] { app, procs, stop, cache, data, uninstall });
        }

        private void DoAction(object sender, DoWorkEventArgs e)
        {
            object[] args = (object[])e.Argument;
            AppInfo app = (AppInfo)args[0];
            List<ProcessInfo> procs = (List<ProcessInfo>)args[1];
            bool doStop = (bool)args[2];
            bool doCache = (bool)args[3];
            bool doData = (bool)args[4];
            bool doUninstall = args.Length > 5 && (bool)args[5];

            Action<string> log = s => AppendLog("  " + s, Theme.Text);
            // Refresh process list on the worker thread so PIDs are current without blocking the UI.
            procs = Engine.FindProcesses(app, true);
            if (doUninstall)
            {
                _actionWorker.ReportProgress(0, "Uninstalling " + app.DisplayName + "...");
                UninstallResult r = Engine.ForceUninstall(app, procs, log);
                AppendLog("  Install folders removed: " + r.RemovedFolders.Count, Theme.Red);
                AppendLog("  Data and cache cleared: " + Engine.FormatBytes(r.DataResult.Bytes) +
                          " (" + r.DataResult.Files + " files, " + r.DataResult.Failed.Count + " skipped)", Theme.Green);
                AppendLog("  Registry entry removed: " + (r.RegistryRemoved ? "yes" : "no"), Theme.Muted);
                foreach (string f in r.Failed) AppendLog("    ! " + f, Theme.Amber);
                _actionWorker.ReportProgress(100);
                return;
            }

            int totalSteps = (doStop ? procs.Count : 0) +
                             (doCache ? app.CacheDirs.Count : 0) +
                             (doData ? app.DataDirs.Count : 0);
            if (totalSteps == 0) totalSteps = 1;
            int step = 0;

            if (doStop)
            {
                _actionWorker.ReportProgress(0, "Stopping processes of " + app.DisplayName + "...");
                int n = Engine.StopProcesses(procs, log);
                AppendLog("  Processes stopped: " + n, Theme.Red);
                step += procs.Count;
                _actionWorker.ReportProgress((int)(100 * step / totalSteps));
                System.Threading.Thread.Sleep(400);
            }

            if (doCache)
            {
                _actionWorker.ReportProgress((int)(100 * step / totalSteps), "Clearing cache of " + app.DisplayName + "...");
                DeleteResult r = Engine.DeletePaths(app.CacheDirs, log, p =>
                {
                    step++;
                    _actionWorker.ReportProgress(Math.Min(99, (int)(100 * step / totalSteps)));
                });
                AppendLog("  Cache cleared: " + Engine.FormatBytes(r.Bytes) +
                          " (" + r.Files + " files, " + r.Directories + " folders, " + r.Failed.Count + " skipped)", Theme.Green);
                foreach (string f in r.Failed) AppendLog("    ! " + f, Theme.Amber);
            }

            if (doData)
            {
                _actionWorker.ReportProgress((int)(100 * step / totalSteps), "Clearing data of " + app.DisplayName + "...");
                DeleteResult r = Engine.DeletePaths(app.DataDirs, log, p =>
                {
                    step++;
                    _actionWorker.ReportProgress(Math.Min(99, (int)(100 * step / totalSteps)));
                });
                AppendLog("  Data cleared: " + Engine.FormatBytes(r.Bytes) +
                          " (" + r.Files + " files, " + r.Directories + " folders, " + r.Failed.Count + " skipped)", Theme.Green);
                foreach (string f in r.Failed) AppendLog("    ! " + f, Theme.Amber);
            }
            _actionWorker.ReportProgress(100);
        }

        /// <summary>Stable sorting that survives filtering and understands formatted byte sizes.</summary>
        private class AppListComparer : System.Collections.IComparer
        {
            private readonly int _column;
            private readonly SortOrder _order;

            public AppListComparer(int column, SortOrder order)
            {
                _column = column;
                _order = order;
            }

            public int Compare(object x, object y)
            {
                ListViewItem a = x as ListViewItem;
                ListViewItem b = y as ListViewItem;
                if (a == null || b == null) return 0;
                int result;
                if (_column == 2)
                    result = ParseBytes(a.SubItems[_column].Text).CompareTo(ParseBytes(b.SubItems[_column].Text));
                else
                    result = string.Compare(a.SubItems[_column].Text, b.SubItems[_column].Text,
                                            StringComparison.OrdinalIgnoreCase);
                return _order == SortOrder.Descending ? -result : result;
            }

            private static double ParseBytes(string text)
            {
                if (string.IsNullOrWhiteSpace(text)) return 0;
                string[] parts = text.Trim().Split(' ');
                double n;
                if (!double.TryParse(parts[0], System.Globalization.NumberStyles.Float,
                                     System.Globalization.CultureInfo.InvariantCulture, out n)) return 0;
                if (parts.Length < 2) return n;
                switch (parts[1].ToUpperInvariant())
                {
                    case "KB": return n * 1024;
                    case "MB": return n * 1024 * 1024;
                    case "GB": return n * 1024 * 1024 * 1024;
                    case "TB": return n * 1024 * 1024 * 1024 * 1024;
                    default: return n;
                }
            }
        }
    }

    /// <summary>White top bar with a subtle bottom divider and responsive two-column layout.</summary>
    internal class HeaderBar : Panel
    {
        public HeaderBar()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.DoubleBuffer | ControlStyles.ResizeRedraw, true);
            BackColor = Theme.Card;
        }

        public void Setup(Control brand, Control[] tools, int gap)
        {
            TableLayoutPanel layout = new TableLayoutPanel();
            layout.Dock = DockStyle.Fill;
            layout.ColumnCount = 2;
            layout.RowCount = 1;
            layout.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100f));
            layout.ColumnStyles.Add(new ColumnStyle(SizeType.AutoSize));
            layout.RowStyles.Add(new RowStyle(SizeType.Percent, 100f));
            layout.Padding = new Padding(18, 10, 18, 10);
            layout.Margin = new Padding(0);

            brand.Dock = DockStyle.Fill;
            brand.Margin = new Padding(0);
            layout.Controls.Add(brand, 0, 0);

            FlowLayoutPanel right = new FlowLayoutPanel();
            right.FlowDirection = FlowDirection.LeftToRight;
            right.WrapContents = false;
            right.AutoSize = true;
            right.AutoSizeMode = AutoSizeMode.GrowAndShrink;
            right.Margin = new Padding(0);
            for (int i = 0; i < tools.Length; i++)
            {
                tools[i].Margin = new Padding(0, 0, i < tools.Length - 1 ? gap : 0, 0);
                right.Controls.Add(tools[i]);
            }
            layout.Controls.Add(right, 1, 0);
            Controls.Add(layout);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            using (Pen p = new Pen(Theme.Border))
                e.Graphics.DrawLine(p, 0, Height - 1, Width, Height - 1);
            base.OnPaint(e);
        }
    }

    /// <summary>Modern confirmation dialog listing every affected process and path.</summary>
    internal class ConfirmForm : Form
    {
        public ConfirmForm(string appName, string operation, List<ProcessInfo> procs,
                           List<string> paths, bool requiresDataAck,
                           IEnumerable<string> extraLines = null, string ackText = null)
        {
            AutoScaleMode = AutoScaleMode.Dpi;
            Text = "Confirm " + operation;
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); }
            catch { }
            Size = new Size(760, 540);
            MinimumSize = new Size(580, 400);
            StartPosition = FormStartPosition.CenterParent;
            FormBorderStyle = FormBorderStyle.FixedDialog;
            MaximizeBox = false;
            MinimizeBox = false;
            ShowInTaskbar = false;
            BackColor = Theme.Bg;
            Font = Theme.Ui(Theme.BodySize);
            Padding = new Padding(14);

            CardPanel card = new CardPanel();
            card.Dock = DockStyle.Fill;

            Panel footer = new Panel();
            footer.Dock = DockStyle.Bottom;
            footer.Height = requiresDataAck ? 92 : 54;
            footer.BackColor = Theme.Card;

            CheckBox ack = null;
            if (requiresDataAck)
            {
                ack = new CheckBox();
                ack.Text = ackText ?? "I understand this permanently deletes app data (settings, saved files, sign-in).";
                ack.Dock = DockStyle.Fill;
                ack.Font = Theme.Ui(Theme.BodySize, FontStyle.Bold);
                ack.ForeColor = Theme.Red;
                ack.Padding = new Padding(20, 4, 0, 0);
                footer.Controls.Add(ack); // index 0 (Fill)
            }

            FlowLayoutPanel buttons = new FlowLayoutPanel();
            buttons.Dock = DockStyle.Bottom;
            buttons.Height = 50;
            buttons.FlowDirection = FlowDirection.RightToLeft;
            buttons.Padding = new Padding(0, 6, 18, 0);
            ModernButton ok = new ModernButton();
            ok.Text = "Continue";
            ok.Accent = requiresDataAck ? Theme.Red : Theme.Accent;
            ok.SoftBack = requiresDataAck ? Theme.RedSoft : Theme.AccentSoft;
            ok.Icon = ackText != null ? IconKind.Uninstall : IconKind.Stop;
            ok.Solid = ackText != null;
            ok.Width = 136;
            ok.Height = 38;
            ok.DialogResult = DialogResult.OK;
            ok.Enabled = !requiresDataAck;
            ModernButton cancel = new ModernButton();
            cancel.Text = "Cancel";
            cancel.Accent = Theme.Muted;
            cancel.SoftBack = Theme.RowAlt;
            cancel.Icon = IconKind.Help;
            cancel.Width = 112;
            cancel.Height = 38;
            cancel.DialogResult = DialogResult.Cancel;
            buttons.Controls.Add(ok);
            buttons.Controls.Add(cancel);
            footer.Controls.Add(buttons); // index 1 (Bottom)
            card.Controls.Add(footer);

            Panel banner = new Panel();
            banner.Dock = DockStyle.Top;
            banner.Height = 96;
            banner.BackColor = requiresDataAck ? Theme.AmberSoft : Theme.AccentSoft;
            TableLayoutPanel bannerText = new TableLayoutPanel();
            bannerText.Dock = DockStyle.Fill;
            bannerText.ColumnCount = 1;
            bannerText.RowCount = 2;
            bannerText.Padding = new Padding(20, 12, 20, 10);
            bannerText.RowStyles.Add(new RowStyle(SizeType.Absolute, 32));
            bannerText.RowStyles.Add(new RowStyle(SizeType.Percent, 100));
            Label head = MakeBannerLabel(operation + "  \u2014  " + appName,
                Theme.Ui(14F, FontStyle.Bold), requiresDataAck ? Theme.Amber : Theme.Accent);
            Label sub = MakeBannerLabel(ackText != null
                ? "This permanently uninstalls the application, removes its install folder and registry entry, and deletes all saved data."
                : requiresDataAck
                    ? "This permanently deletes the application's local data and cache. This cannot be undone."
                    : "Review the processes and folders that will be affected before continuing.",
                Theme.Ui(Theme.BodySize), Theme.Muted);
            bannerText.Controls.Add(head, 0, 0);
            bannerText.Controls.Add(sub, 0, 1);
            banner.Controls.Add(bannerText);
            card.Controls.Add(banner);

            ModernListBox list = new ModernListBox();
            list.Dock = DockStyle.Fill;
            list.DotColor = requiresDataAck ? Theme.Amber : Theme.Accent;
            StringBuilder sb = new StringBuilder();
            if (extraLines != null)
            {
                foreach (string line in extraLines) sb.AppendLine(line);
                sb.AppendLine();
            }
            if (procs.Count > 0)
            {
                sb.AppendLine("[ PROCESSES TO STOP ]");
                foreach (ProcessInfo p in procs)
                    sb.AppendLine("  " + p.Name + "  (PID " + p.Id + ")");
                sb.AppendLine();
            }
            if (paths.Count > 0)
            {
                sb.AppendLine("[ PATHS TO DELETE ]");
                foreach (string p in paths) sb.AppendLine("  " + p);
            }
            if (sb.Length == 0) sb.AppendLine("No matching processes or folders were found.");
            foreach (string line in sb.ToString().TrimEnd('\r', '\n').Split('\n'))
                list.Items.Add(line.TrimEnd('\r'));
            card.Controls.Add(list);
            card.Controls.SetChildIndex(list, 0); // Fill first, then Top, then Bottom

            Label caption = new Label();
            caption.Text = "   Affected processes (" + procs.Count + ") and locations (" + paths.Count + ")";
            caption.Font = Theme.Ui(Theme.BodySize, FontStyle.Bold);
            caption.ForeColor = Theme.Muted;
            caption.Dock = DockStyle.Top;
            caption.Height = 34;
            card.Controls.Add(caption);
            card.Controls.SetChildIndex(caption, 1);

            Controls.Add(card);

            if (ack != null) ack.CheckedChanged += delegate { ok.Enabled = ack.Checked; };
            AcceptButton = ok;
            CancelButton = cancel;
            AutoScaleDimensions = new SizeF(96F, 96F);
        }

        private static Label MakeBannerLabel(string text, Font font, Color color)
        {
            Label l = new Label();
            l.Text = text;
            l.Font = font;
            l.ForeColor = color;
            l.Dock = DockStyle.Fill;
            l.TextAlign = ContentAlignment.MiddleLeft;
            l.Margin = new Padding(0);
            return l;
        }
    }
}
