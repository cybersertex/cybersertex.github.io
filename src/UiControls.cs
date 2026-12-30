using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;

namespace AppCleaner
{
    internal static class Theme
    {
        public static readonly Color Bg = Color.FromArgb(243, 245, 249);
        public static readonly Color Card = Color.FromArgb(255, 255, 255);
        public static readonly Color Border = Color.FromArgb(224, 231, 240);
        public static readonly Color Divider = Color.FromArgb(238, 242, 247);
        public static readonly Color Text = Color.FromArgb(30, 41, 59);
        public static readonly Color Muted = Color.FromArgb(100, 116, 139);
        public static readonly Color Faint = Color.FromArgb(148, 163, 184);

        public static readonly Color Accent = Color.FromArgb(37, 99, 235);
        public static readonly Color AccentSoft = Color.FromArgb(239, 246, 255);
        public static readonly Color AccentBorder = Color.FromArgb(191, 219, 254);
        public static readonly Color Selection = Color.FromArgb(232, 241, 255);
        public static readonly Color Hover = Color.FromArgb(246, 249, 253);
        public static readonly Color RowAlt = Color.FromArgb(249, 251, 253);

        public static readonly Color Green = Color.FromArgb(5, 150, 105);
        public static readonly Color GreenSoft = Color.FromArgb(236, 253, 245);
        public static readonly Color Amber = Color.FromArgb(217, 119, 6);
        public static readonly Color AmberSoft = Color.FromArgb(255, 251, 235);
        public static readonly Color Red = Color.FromArgb(220, 38, 38);
        public static readonly Color RedSoft = Color.FromArgb(254, 242, 242);
        public static readonly Color Indigo = Color.FromArgb(79, 70, 229);
        public static readonly Color IndigoSoft = Color.FromArgb(238, 242, 255);

        // Consistent typographic scale (points, scales cleanly with DPI)
        public const float TitleSize = 16F;
        public const float AppNameSize = 14F;
        public const float CardTitleSize = 10.5F;
        public const float ButtonTitleSize = 10F;
        public const float BodySize = 9.5F;
        public const float SmallSize = 9F;
        public const float MonoSize = 9F;

        private static readonly Dictionary<string, Font> FontCache = new Dictionary<string, Font>();
        private static readonly Dictionary<string, SolidBrush> BrushCache = new Dictionary<string, SolidBrush>();
        private static readonly Dictionary<string, Pen> PenCache = new Dictionary<string, Pen>();

        public static Font Ui(float size, FontStyle style = FontStyle.Regular)
        {
            return CachedUi(size, style);
        }

        public static Font CachedUi(float size, FontStyle style = FontStyle.Regular)
        {
            string key = "U:" + size.ToString(System.Globalization.CultureInfo.InvariantCulture) + ":" + (int)style;
            Font f;
            if (!FontCache.TryGetValue(key, out f))
            {
                f = new Font("Segoe UI", size, style);
                FontCache[key] = f;
            }
            return f;
        }

        public static Font Mono(float size = MonoSize)
        {
            return CachedMono(size);
        }

        public static Font CachedMono(float size = MonoSize)
        {
            string key = "M:" + size.ToString(System.Globalization.CultureInfo.InvariantCulture);
            Font f;
            if (!FontCache.TryGetValue(key, out f))
            {
                f = new Font("Consolas", size);
                FontCache[key] = f;
            }
            return f;
        }

        public static SolidBrush Brush(Color color)
        {
            string key = color.ToArgb().ToString("X8");
            SolidBrush b;
            if (!BrushCache.TryGetValue(key, out b))
            {
                b = new SolidBrush(color);
                BrushCache[key] = b;
            }
            return b;
        }

        public static Pen Pen(Color color, float width = 1f)
        {
            string key = color.ToArgb().ToString("X8") + ":" + width.ToString(System.Globalization.CultureInfo.InvariantCulture);
            Pen p;
            if (!PenCache.TryGetValue(key, out p))
            {
                p = new Pen(color, width);
                PenCache[key] = p;
            }
            return p;
        }

        /// <summary>Effective background color behind a control, for clean rounded corners.</summary>
        public static Color ParentBackColor(Control control)
        {
            Control c = control == null ? null : control.Parent;
            while (c != null)
            {
                Color bc = c.BackColor;
                if (bc != Color.Transparent) return bc;
                c = c.Parent;
            }
            return Card;
        }

        public static GraphicsPath RoundedRect(Rectangle rect, int radius)
        {
            GraphicsPath path = new GraphicsPath();
            int r = Math.Max(1, Math.Min(radius, Math.Min(rect.Width, rect.Height) / 2));
            int d = r * 2;
            path.AddArc(rect.X, rect.Y, d, d, 180, 90);
            path.AddArc(rect.Right - d, rect.Y, d, d, 270, 90);
            path.AddArc(rect.Right - d, rect.Bottom - d, d, d, 0, 90);
            path.AddArc(rect.X, rect.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }

        public static void DrawRounded(Graphics g, Rectangle rect, int radius, Color fill, Color border)
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            using (GraphicsPath path = RoundedRect(rect, radius))
            {
                g.FillPath(Brush(fill), path);
                if (!border.IsEmpty)
                    g.DrawPath(Pen(border, 1f), path);
            }
        }

        public static void ClearToParent(Graphics g, Control control)
        {
            g.Clear(ParentBackColor(control));
        }

        public static Color Blend(Color a, Color b, double t)
        {
            return Color.FromArgb(
                (int)(a.R + (b.R - a.R) * t),
                (int)(a.G + (b.G - a.G) * t),
                (int)(a.B + (b.B - a.B) * t));
        }
    }

    /// <summary>Rounded white surface used for every section of the interface.</summary>
    internal class CardPanel : Panel
    {
        private int _radius = 14;
        private Color _borderColor = Theme.Border;

        public int Radius
        {
            get { return _radius; }
            set { _radius = value; Invalidate(); }
        }

        public Color BorderColor
        {
            get { return _borderColor; }
            set { _borderColor = value; Invalidate(); }
        }

        public CardPanel()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.DoubleBuffer | ControlStyles.ResizeRedraw, true);
            BackColor = Theme.Card;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Theme.ClearToParent(e.Graphics, this);
            Rectangle r = new Rectangle(0, 0, Math.Max(1, Width - 1), Math.Max(1, Height - 1));
            Theme.DrawRounded(e.Graphics, r, _radius, BackColor, _borderColor);
            base.OnPaint(e);
        }
    }

    /// <summary>Card header strip with title, optional subtitle and right-hand badge.</summary>
    internal class CardHeader : Panel
    {
        private string _title = "";
        private string _badge = "";
        private Color _badgeColor = Theme.Accent;
        private Color _badgeBack = Theme.AccentSoft;

        public string Title
        {
            get { return _title; }
            set { _title = value ?? ""; Invalidate(); }
        }

        public string Badge
        {
            get { return _badge; }
            set { _badge = value ?? ""; Invalidate(); }
        }

        public Color BadgeColor
        {
            get { return _badgeColor; }
            set { _badgeColor = value; Invalidate(); }
        }

        public Color BadgeBack
        {
            get { return _badgeBack; }
            set { _badgeBack = value; Invalidate(); }
        }

        public CardHeader()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.DoubleBuffer | ControlStyles.ResizeRedraw, true);
            BackColor = Color.Transparent;
            Height = 44;
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            Theme.ClearToParent(g, this);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.DrawLine(Theme.Pen(Theme.Divider), 16, Height - 1, Width - 16, Height - 1);

            Font titleFont = Theme.CachedUi(Theme.CardTitleSize, FontStyle.Bold);
            Font badgeFont = Theme.CachedUi(Theme.SmallSize, FontStyle.Bold);
            int reserved = 32;
            if (!string.IsNullOrEmpty(_badge))
            {
                Size sz = TextRenderer.MeasureText(g, _badge, badgeFont, Size.Empty, TextFormatFlags.NoPadding);
                int w = sz.Width + 20;
                int h = Math.Min(24, Height - 8);
                Rectangle badgeRect = new Rectangle(Width - w - 16, (Height - h) / 2, w, h);
                Theme.DrawRounded(g, badgeRect, h / 2, _badgeBack, Color.Empty);
                TextRenderer.DrawText(g, _badge, badgeFont, badgeRect, _badgeColor,
                    TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
                reserved = w + 34;
            }

            TextRenderer.DrawText(g, _title, titleFont,
                new Rectangle(18, 0, Math.Max(20, Width - reserved - 18), Height), Theme.Text,
                TextFormatFlags.VerticalCenter | TextFormatFlags.Left | TextFormatFlags.EndEllipsis);
            base.OnPaint(e);
        }
    }

    public enum IconKind { Stop, Cache, Data, StopCache, Reset, Uninstall, Refresh, Shield, Help }

    /// <summary>Modern rounded action button with an icon, main caption and description.</summary>
    internal class ModernButton : Panel, IButtonControl
    {
        private DialogResult _dialogResult = DialogResult.None;
        private Color _accent = Theme.Accent;
        private Color _soft = Theme.AccentSoft;
        private string _subText = "";
        private IconKind _icon = IconKind.Stop;
        private bool _hover;
        private bool _pressed;
        private bool _solid;

        public bool Solid
        {
            get { return _solid; }
            set { _solid = value; Invalidate(); }
        }

        public DialogResult DialogResult
        {
            get { return _dialogResult; }
            set { _dialogResult = value; }
        }

        public void NotifyDefault(bool value) { }

        public void PerformClick() { OnClick(EventArgs.Empty); }

        protected override void OnClick(EventArgs e)
        {
            if (_dialogResult != DialogResult.None)
            {
                Form form = FindForm();
                if (form != null) form.DialogResult = _dialogResult;
            }
            base.OnClick(e);
        }

        public Color Accent
        {
            get { return _accent; }
            set { _accent = value; Invalidate(); }
        }

        public Color SoftBack
        {
            get { return _soft; }
            set { _soft = value; Invalidate(); }
        }

        public string SubText
        {
            get { return _subText; }
            set { _subText = value ?? ""; Invalidate(); }
        }

        public IconKind Icon
        {
            get { return _icon; }
            set { _icon = value; Invalidate(); }
        }

        public ModernButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.DoubleBuffer | ControlStyles.ResizeRedraw, true);
            BackColor = Color.Transparent;
            Font = Theme.Ui(Theme.ButtonTitleSize, FontStyle.Bold);
            Cursor = Cursors.Hand;
            Height = 64;
        }

        protected override void OnMouseEnter(EventArgs e) { _hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { _hover = false; _pressed = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnMouseDown(MouseEventArgs e) { _pressed = true; Invalidate(); base.OnMouseDown(e); }
        protected override void OnMouseUp(MouseEventArgs e) { _pressed = false; Invalidate(); base.OnMouseUp(e); }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            Theme.ClearToParent(g, this);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            Rectangle r = new Rectangle(0, 0, Math.Max(1, Width - 1), Math.Max(1, Height - 1));

            Color fill = Enabled ? _soft : Color.FromArgb(248, 250, 252);
            Color border = Enabled ? Theme.Blend(_soft, _accent, 0.28f) : Theme.Divider;
            if (_solid && Enabled)
            {
                fill = _accent;
                border = Theme.Blend(_accent, Color.Black, 0.08);
                if (_hover) fill = Theme.Blend(_accent, Color.Black, 0.10);
                if (_pressed) fill = Theme.Blend(_accent, Color.Black, 0.18);
            }
            else
            {
                if (Enabled && _hover) fill = Theme.Blend(_soft, _accent, 0.10);
                if (Enabled && _pressed) fill = Theme.Blend(_soft, _accent, 0.20);
            }
            Theme.DrawRounded(g, r, 10, fill, border);

            bool twoLine = Height >= 46 && !string.IsNullOrEmpty(_subText);
            int iconSize = twoLine ? Math.Min(34, Math.Max(24, Height - 26)) : Math.Min(24, Math.Max(18, Height - 10));
            Rectangle iconRect = new Rectangle(11, (Height - iconSize) / 2, iconSize, iconSize);
            Color iconBack = !Enabled ? Theme.Faint :
                             _solid ? Color.FromArgb(64, 255, 255, 255) : _accent;
            Theme.DrawRounded(g, iconRect, Math.Max(6, iconSize / 4), iconBack, Color.Empty);
            Color iconColor = Enabled ? Color.White : Color.FromArgb(245, 247, 250);
            if (twoLine)
                DrawIcon(g, iconRect, iconColor, _icon);
            else
                IconPainter.Draw(g, iconRect, iconColor, _icon);

            int textX = 11 + iconSize + 11;
            Rectangle textRect = new Rectangle(textX, 2, Math.Max(20, Width - textX - 10), Height - 4);
            Color mainColor = !Enabled ? Theme.Faint : (_solid ? Color.White : Theme.Text);
            Color subColor = !Enabled ? Theme.Faint : (_solid ? Color.FromArgb(235, 240, 255) : Theme.Muted);

            Font mainFont = Theme.CachedUi(Theme.ButtonTitleSize, FontStyle.Bold);
            Font subFont = Theme.CachedUi(Theme.SmallSize);
            if (twoLine)
            {
                int mainH = TextRenderer.MeasureText(g, Text, mainFont, Size.Empty, TextFormatFlags.NoPadding).Height;
                int subH = TextRenderer.MeasureText(g, _subText, subFont, Size.Empty, TextFormatFlags.NoPadding).Height;
                int totalH = mainH + 3 + subH;
                int top = Math.Max(2, (Height - totalH) / 2);
                TextRenderer.DrawText(g, Text, mainFont,
                    new Rectangle(textRect.X, top, textRect.Width, mainH + 2), mainColor,
                    TextFormatFlags.Left | TextFormatFlags.Top | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding);
                TextRenderer.DrawText(g, _subText, subFont,
                    new Rectangle(textRect.X, top + mainH + 3, textRect.Width, subH + 2), subColor,
                    TextFormatFlags.Left | TextFormatFlags.Top | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding);
            }
            else
            {
                TextRenderer.DrawText(g, Text, mainFont, textRect, mainColor,
                    TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding);
            }
        }

        private static void DrawIcon(Graphics g, Rectangle box, Color color, IconKind kind)
        {
            int cx = box.X + box.Width / 2;
            int cy = box.Y + box.Height / 2;
            Pen pen = Theme.Pen(color, 1.8f);
            SolidBrush brush = Theme.Brush(color);
            switch (kind)
            {
                case IconKind.Stop:
                    Theme.DrawRounded(g, new Rectangle(cx - 8, cy - 8, 16, 16), 3, color, Color.Empty);
                    break;
                case IconKind.Cache:
                    for (int i = 0; i < 3; i++)
                    {
                        int y = cy - 8 + i * 6;
                        g.DrawPolygon(pen, new Point[] {
                            new Point(cx, y), new Point(cx + 9, y + 3),
                            new Point(cx, y + 6), new Point(cx - 9, y + 3) });
                    }
                    break;
                case IconKind.Data:
                    g.DrawLines(pen, new Point[] {
                        new Point(cx - 10, cy - 7), new Point(cx - 2, cy - 7),
                        new Point(cx, cy - 4), new Point(cx + 10, cy - 4),
                        new Point(cx + 10, cy + 8), new Point(cx - 10, cy + 8),
                        new Point(cx - 10, cy - 7) });
                    g.DrawLine(pen, cx - 10, cy - 1, cx + 10, cy - 1);
                    break;
                case IconKind.StopCache:
                    Theme.DrawRounded(g, new Rectangle(cx - 9, cy - 8, 11, 11), 2, color, Color.Empty);
                    g.DrawEllipse(pen, cx + 1, cy - 1, 9, 9);
                    break;
                case IconKind.Reset:
                    g.DrawPolygon(pen, new Point[] {
                        new Point(cx, cy - 9), new Point(cx + 10, cy + 8), new Point(cx - 10, cy + 8) });
                    g.DrawLine(pen, cx, cy - 2, cx, cy + 3);
                    g.FillEllipse(brush, cx - 1.2f, cy + 5, 2.4f, 2.4f);
                    break;
                case IconKind.Uninstall:
                    g.DrawLine(pen, cx - 3, cy - 10, cx + 3, cy - 10);
                    g.DrawLine(pen, cx - 9, cy - 7, cx + 9, cy - 7);
                    g.DrawLines(pen, new Point[] {
                        new Point(cx - 8, cy - 7), new Point(cx - 7, cy + 9),
                        new Point(cx + 7, cy + 9), new Point(cx + 8, cy - 7) });
                    g.DrawLine(pen, cx - 3, cy - 3, cx - 3, cy + 6);
                    g.DrawLine(pen, cx + 3, cy - 3, cx + 3, cy + 6);
                    break;
                default:
                    IconPainter.Draw(g, box, color, IconKind.Help);
                    break;
            }
        }
    }

    /// <summary>Compact toolbar button with icon and label.</summary>
    internal class ToolButton : Panel
    {
        private string _text = "";
        private IconKind _icon = IconKind.Refresh;
        private bool _hover;
        private bool _pressed;
        private bool _flatText;

        public string TextValue
        {
            get { return _text; }
            set { _text = value ?? ""; Invalidate(); }
        }

        public IconKind Icon
        {
            get { return _icon; }
            set { _icon = value; Invalidate(); }
        }

        public bool FlatText
        {
            get { return _flatText; }
            set { _flatText = value; Invalidate(); }
        }

        public event EventHandler Clicked;

        public ToolButton()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.DoubleBuffer | ControlStyles.ResizeRedraw, true);
            Cursor = Cursors.Hand;
            Height = 36;
        }

        protected override void OnMouseEnter(EventArgs e) { _hover = true; Invalidate(); base.OnMouseEnter(e); }
        protected override void OnMouseLeave(EventArgs e) { _hover = false; _pressed = false; Invalidate(); base.OnMouseLeave(e); }
        protected override void OnMouseDown(MouseEventArgs e) { _pressed = true; Invalidate(); base.OnMouseDown(e); }
        protected override void OnMouseUp(MouseEventArgs e)
        {
            bool wasPressed = _pressed;
            _pressed = false; Invalidate();
            base.OnMouseUp(e);
            if (wasPressed && Clicked != null) Clicked(this, EventArgs.Empty);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            Theme.ClearToParent(g, this);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            Rectangle r = new Rectangle(0, 0, Math.Max(1, Width - 1), Math.Max(1, Height - 1));
            Color fill = Color.Empty, border = Color.Empty;
            if (!_flatText && Enabled)
            {
                fill = _hover ? Theme.AccentSoft : Theme.Card;
                border = _hover ? Theme.AccentBorder : Theme.Border;
            }
            else if (_hover && Enabled)
            {
                fill = Theme.Hover;
            }
            if (fill != Color.Empty) Theme.DrawRounded(g, r, 8, fill, border);

            Color iconColor = Enabled ? Theme.Accent : Theme.Faint;
            Font f = Theme.CachedUi(Theme.BodySize, FontStyle.Bold);
            Size sz = TextRenderer.MeasureText(g, _text, f, Size.Empty, TextFormatFlags.NoPadding);
            int total = 20 + sz.Width + 4;
            int x = Math.Max(4, (Width - total) / 2);
            IconPainter.Draw(g, new Rectangle(x, (Height - 16) / 2, 16, 16), iconColor, _icon);
            TextRenderer.DrawText(g, _text, f,
                new Rectangle(x + 20, 0, sz.Width + 6, Height),
                Enabled ? Theme.Text : Theme.Faint,
                TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
        }
    }

    internal static class IconPainter
    {
        public static void Draw(Graphics g, Rectangle box, Color color, IconKind kind)
        {
            int cx = box.X + box.Width / 2;
            int cy = box.Y + box.Height / 2;
            Pen pen = Theme.Pen(color, 1.6f);
            SolidBrush brush = Theme.Brush(color);
            switch (kind)
            {
                case IconKind.Refresh:
                    g.DrawArc(pen, cx - 6, cy - 6, 12, 12, 40, 280);
                    g.FillPolygon(brush, new Point[] {
                        new Point(cx + 6, cy - 6), new Point(cx + 2, cy - 6), new Point(cx + 6, cy - 2) });
                    break;
                case IconKind.Shield:
                    g.DrawPolygon(pen, new Point[] {
                        new Point(cx, cy - 7), new Point(cx + 6, cy - 4),
                        new Point(cx + 5, cy + 3), new Point(cx, cy + 7),
                        new Point(cx - 5, cy + 3), new Point(cx - 6, cy - 4),
                        new Point(cx, cy - 7) });
                    break;
                case IconKind.Uninstall:
                    g.DrawLine(pen, cx - 2, cy - 7, cx + 2, cy - 7);
                    g.DrawLine(pen, cx - 6, cy - 5, cx + 6, cy - 5);
                    g.DrawLines(pen, new Point[] {
                        new Point(cx - 5, cy - 5), new Point(cx - 4, cy + 6),
                        new Point(cx + 4, cy + 6), new Point(cx + 5, cy - 5) });
                    break;
                case IconKind.Help:
                    g.DrawEllipse(pen, cx - 6, cy - 6, 12, 12);
                    TextRenderer.DrawText(g, "?", Theme.CachedUi(9F, FontStyle.Bold),
                        new Rectangle(cx - 6, cy - 6, 12, 12), color,
                        TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
                    break;
                default:
                    g.FillEllipse(brush, cx - 3, cy - 3, 6, 6);
                    break;
            }
        }
    }

    /// <summary>Styled search entry with magnifier and clear button.</summary>
    internal class SearchBox : Panel
    {
        private readonly TextBox _input;
        private readonly Label _clear;
        private bool _focused;

        public string Query
        {
            get { return _input.Text; }
            set { _input.Text = value ?? ""; }
        }

        public event EventHandler QueryChanged;

        public SearchBox()
        {
            SetStyle(ControlStyles.AllPaintingInWmPaint | ControlStyles.UserPaint |
                     ControlStyles.DoubleBuffer | ControlStyles.ResizeRedraw, true);
            Height = 36;
            BackColor = Theme.Card;

            _input = new TextBox();
            _input.BorderStyle = BorderStyle.None;
            _input.Font = Theme.Ui(Theme.BodySize);
            _input.ForeColor = Theme.Text;
            _input.Enter += delegate { _focused = true; Invalidate(); };
            _input.Leave += delegate { _focused = false; Invalidate(); };
            _input.TextChanged += delegate { _clear.Visible = _input.Text.Length > 0; OnQueryChanged(); };
            Controls.Add(_input);

            _clear = new Label();
            _clear.Text = "\u00d7";
            _clear.Font = Theme.Ui(13F);
            _clear.ForeColor = Theme.Muted;
            _clear.Size = new Size(24, 24);
            _clear.Cursor = Cursors.Hand;
            _clear.Visible = false;
            _clear.Click += delegate { _input.Clear(); _input.Focus(); };
            Controls.Add(_clear);

            Resize += delegate { LayoutChildren(); };
            LayoutChildren();
        }

        private void LayoutChildren()
        {
            int y = (Height - 22) / 2;
            _input.Location = new Point(36, y);
            _input.Width = Math.Max(40, Width - 68);
            _clear.Location = new Point(Width - 30, (Height - 24) / 2);
        }

        public void FocusInput() { _input.Focus(); }

        private void OnQueryChanged()
        {
            if (QueryChanged != null) QueryChanged(this, EventArgs.Empty);
        }

        protected override void OnPaint(PaintEventArgs e)
        {
            Graphics g = e.Graphics;
            Theme.ClearToParent(g, this);
            Theme.DrawRounded(g, new Rectangle(0, 0, Width - 1, Height - 1), 9,
                Theme.Card, _focused ? Theme.AccentBorder : Theme.Border);
            g.SmoothingMode = SmoothingMode.AntiAlias;
            Pen p = Theme.Pen(_focused ? Theme.Accent : Theme.Muted, 1.7f);
            g.DrawEllipse(p, 12, 12, 10, 10);
            g.DrawLine(p, 19, 19, 24, 24);
            base.OnPaint(e);
        }
    }

    /// <summary>Owner-drawn modern app list with alternating rows and accent selection.</summary>
    internal class ModernListView : ListView
    {
        private int _hover = -1;
        private bool _autoFillFirst = true;

        public bool AutoFillFirstColumn
        {
            get { return _autoFillFirst; }
            set { _autoFillFirst = value; if (value) ResizeColumns(); }
        }

        public ModernListView()
        {
            SetStyle(ControlStyles.DoubleBuffer | ControlStyles.AllPaintingInWmPaint, true);
            View = View.Details;
            OwnerDraw = true;
            FullRowSelect = true;
            GridLines = false;
            HideSelection = false;
            MultiSelect = false;
            BorderStyle = BorderStyle.None;
            BackColor = Theme.Card;
            Font = Theme.Ui(Theme.BodySize);
            Resize += delegate { ResizeColumns(); };
        }

        private void ResizeColumns()
        {
            if (!_autoFillFirst || Columns.Count < 3 || ClientSize.Width < 120) return;
            int other = 0;
            for (int i = 1; i < Columns.Count; i++) other += Columns[i].Width;
            int w = Math.Max(160, ClientSize.Width - other - 4);
            if (Columns[0].Width != w) Columns[0].Width = w;
        }

        protected override void OnMouseMove(MouseEventArgs e)
        {
            ListViewItem item = GetItemAt(e.X, e.Y);
            int idx = item == null ? -1 : item.Index;
            if (idx != _hover) { _hover = idx; Invalidate(); }
            base.OnMouseMove(e);
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            if (_hover != -1) { _hover = -1; Invalidate(); }
            base.OnMouseLeave(e);
        }

        protected override void OnDrawColumnHeader(DrawListViewColumnHeaderEventArgs e)
        {
            e.DrawDefault = false;
            Graphics g = e.Graphics;
            g.FillRectangle(Theme.Brush(Theme.RowAlt), e.Bounds);
            g.DrawLine(Theme.Pen(Theme.Divider), e.Bounds.Left, e.Bounds.Bottom - 1, e.Bounds.Right, e.Bounds.Bottom - 1);
            HorizontalAlignment align = e.ColumnIndex < Columns.Count ? Columns[e.ColumnIndex].TextAlign : HorizontalAlignment.Left;
            TextFormatFlags flags = TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding;
            flags |= align == HorizontalAlignment.Right ? TextFormatFlags.Right : TextFormatFlags.Left;
            TextRenderer.DrawText(g, e.Header.Text, Theme.CachedUi(Theme.SmallSize, FontStyle.Bold),
                new Rectangle(e.Bounds.X + 14, e.Bounds.Y, e.Bounds.Width - 24, e.Bounds.Height), Theme.Muted, flags);
        }

        protected override void OnDrawItem(DrawListViewItemEventArgs e)
        {
            e.DrawDefault = false;
            Graphics g = e.Graphics;
            Rectangle r = e.Bounds;
            Color bg = e.Item.Selected ? Theme.Selection :
                       (e.ItemIndex == _hover ? Theme.Hover :
                       (e.ItemIndex % 2 == 1 ? Theme.RowAlt : Theme.Card));
            g.FillRectangle(Theme.Brush(bg), r);
            if (e.Item.Selected)
                g.FillRectangle(Theme.Brush(Theme.Accent), r.X, r.Y, 3, r.Height);
            g.DrawLine(Theme.Pen(Theme.Divider), r.X, r.Bottom - 1, r.Right, r.Bottom - 1);
        }

        protected override void OnDrawSubItem(DrawListViewSubItemEventArgs e)
        {
            e.DrawDefault = false;
            Graphics g = e.Graphics;
            Rectangle r = e.Bounds;
            HorizontalAlignment align = e.ColumnIndex < Columns.Count ? Columns[e.ColumnIndex].TextAlign : HorizontalAlignment.Left;
            TextFormatFlags flags = TextFormatFlags.VerticalCenter | TextFormatFlags.EndEllipsis | TextFormatFlags.NoPadding;
            flags |= align == HorizontalAlignment.Right ? TextFormatFlags.Right : TextFormatFlags.Left;
            Color color = e.Item.Selected ? Theme.Text : (e.ColumnIndex == 0 ? Theme.Text : Theme.Muted);
            Font font = e.ColumnIndex == 0
                ? Theme.CachedUi(Theme.BodySize, FontStyle.Bold)
                : Theme.CachedUi(Theme.SmallSize);
            Rectangle textRect = new Rectangle(r.X + (align == HorizontalAlignment.Right ? 0 : 14),
                r.Y, Math.Max(20, r.Width - 24), r.Height);
            TextRenderer.DrawText(g, e.SubItem.Text, font, textRect, color, flags);
        }
    }

    /// <summary>Clean scrollable list for paths and processes.</summary>
    internal class ModernListBox : ListBox
    {
        private int _hover = -1;
        private Color _dotColor = Theme.Accent;

        public Color DotColor
        {
            get { return _dotColor; }
            set { _dotColor = value; Invalidate(); }
        }

        public ModernListBox()
        {
            DrawMode = DrawMode.OwnerDrawFixed;
            ItemHeight = 27;
            BorderStyle = BorderStyle.None;
            BackColor = Theme.Card;
            Font = Theme.Mono();
            IntegralHeight = false;
            HorizontalScrollbar = true;
            SetStyle(ControlStyles.DoubleBuffer | ControlStyles.AllPaintingInWmPaint, true);
        }

        protected override void OnMouseMove(MouseEventArgs e)
        {
            int idx = IndexFromPoint(e.X, e.Y);
            if (idx != _hover) { _hover = idx; Invalidate(); }
            base.OnMouseMove(e);
        }

        protected override void OnMouseLeave(EventArgs e)
        {
            if (_hover != -1) { _hover = -1; Invalidate(); }
            base.OnMouseLeave(e);
        }

        protected override void OnDrawItem(DrawItemEventArgs e)
        {
            if (e.Index < 0 || e.Index >= Items.Count) return;
            Rectangle r = e.Bounds;
            Color bg = (e.State & DrawItemState.Selected) != 0 ? Theme.Selection :
                       (e.Index == _hover ? Theme.Hover :
                       (e.Index % 2 == 1 ? Theme.RowAlt : Theme.Card));
            e.Graphics.FillRectangle(Theme.Brush(bg), r);
            e.Graphics.FillEllipse(Theme.Brush(_dotColor), r.X + 12, r.Y + (r.Height - 6) / 2, 6, 6);
            string text = Items[e.Index] as string ?? "";
            TextRenderer.DrawText(e.Graphics, text, Theme.CachedMono(),
                new Rectangle(r.X + 26, r.Y, Math.Max(20, r.Width - 34), r.Height), Theme.Text,
                TextFormatFlags.Left | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
            base.OnDrawItem(e);
        }
    }

    /// <summary>Read-only activity log with severity coloring.</summary>
    internal class ModernLogBox : RichTextBox
    {
        private int _lines;

        public ModernLogBox()
        {
            ReadOnly = true;
            BorderStyle = BorderStyle.None;
            BackColor = Theme.Card;
            Font = Theme.Mono();
            ScrollBars = RichTextBoxScrollBars.Vertical;
            WordWrap = false;
            HideSelection = false;
        }

        public void Append(string message, Color color)
        {
            if (IsDisposed) return;
            if (InvokeRequired)
            {
                try { BeginInvoke(new Action<string, Color>(Append), message, color); }
                catch { }
                return;
            }
            SelectionStart = TextLength;
            SelectionColor = Theme.Faint;
            SelectedText = DateTime.Now.ToString("HH:mm:ss") + "  ";
            SelectionColor = color;
            SelectedText = message + Environment.NewLine;
            _lines++;
            if (_lines > 600)
            {
                int nl = Text.IndexOf('\n');
                if (nl >= 0) { SelectionStart = 0; SelectionLength = nl + 1; SelectedText = ""; _lines--; }
            }
            SelectionStart = TextLength;
            SelectionColor = Theme.Text;
            ScrollToCaret();
        }

        public void Append(string message) { Append(message, Theme.Text); }
    }
}
