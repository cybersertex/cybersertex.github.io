using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;

namespace AppCleaner
{
    /// <summary>Generates the multi-resolution app.ico embedded into the portable executables.</summary>
    internal static class MakeIcon
    {
        private static readonly int[] Sizes = new int[] { 16, 24, 32, 48, 64, 128, 256 };

        [STAThread]
        private static void Main(string[] args)
        {
            string output = args.Length > 0 ? args[0] : "app.ico";
            List<byte[]> images = new List<byte[]>();
            foreach (int size in Sizes)
            {
                using (Image img = Render(size))
                using (MemoryStream ms = new MemoryStream())
                {
                    img.Save(ms, ImageFormat.Png);
                    images.Add(ms.ToArray());
                }
            }

            using (FileStream fs = new FileStream(output, FileMode.Create, FileAccess.Write))
            using (BinaryWriter bw = new BinaryWriter(fs))
            {
                bw.Write((ushort)0); // reserved
                bw.Write((ushort)1); // ICO type
                bw.Write((ushort)Sizes.Length);
                int offset = 6 + 16 * Sizes.Length;
                for (int i = 0; i < Sizes.Length; i++)
                {
                    int s = Sizes[i];
                    byte[] data = images[i];
                    bw.Write((byte)(s == 256 ? 0 : s));
                    bw.Write((byte)(s == 256 ? 0 : s));
                    bw.Write((byte)0);
                    bw.Write((byte)0);
                    bw.Write((ushort)1);   // color planes
                    bw.Write((ushort)32);  // bits per pixel
                    bw.Write((uint)data.Length);
                    bw.Write((uint)offset);
                    offset += data.Length;
                }
                foreach (byte[] data in images) bw.Write(data);
            }
            Console.WriteLine("Created " + output + " (" + Sizes.Length + " sizes: " +
                              string.Join(", ", Sizes) + ")");
        }

        private static Image Render(int size)
        {
            int scale = 4;
            int s = size * scale;
            Bitmap hi = new Bitmap(s, s, PixelFormat.Format32bppArgb);
            using (Graphics g = Graphics.FromImage(hi))
            {
                g.SmoothingMode = SmoothingMode.AntiAlias;
                g.CompositingQuality = CompositingQuality.HighQuality;

                int pad = (int)(s * 0.05);
                Rectangle r = new Rectangle(pad, pad, s - pad * 2, s - pad * 2);
                int radius = (int)(s * 0.23);

                // Blue-to-indigo gradient rounded tile
                using (GraphicsPath path = Rounded(r, radius))
                using (LinearGradientBrush grad = new LinearGradientBrush(
                    r, Color.FromArgb(37, 99, 235), Color.FromArgb(79, 70, 229), 45f))
                {
                    g.FillPath(grad, path);
                    using (Pen border = new Pen(Color.FromArgb(140, 190, 255), Math.Max(1, s * 0.012f)))
                        g.DrawPath(border, path);
                }

                // Soft sheen in the upper-left corner
                using (GraphicsPath sheen = new GraphicsPath())
                {
                    sheen.AddArc(new Rectangle(r.X + radius / 2, r.Y + radius / 2, r.Width - radius, r.Height - radius), 180, 90);
                    using (LinearGradientBrush bg = new LinearGradientBrush(r,
                        Color.FromArgb(45, 255, 255, 255), Color.FromArgb(0, 255, 255, 255), 90f))
                        g.FillPath(bg, sheen);
                }

                float cx = s * 0.48f;
                float cy = s * 0.52f;
                float outer = s * 0.28f;
                float inner = s * 0.095f;
                DrawSparkle(g, cx, cy, outer, inner, Color.White);

                if (size >= 32)
                {
                    DrawSparkle(g, s * 0.76f, s * 0.25f, s * 0.09f, s * 0.032f,
                        Color.FromArgb(190, 245, 255));
                    using (SolidBrush dot = new SolidBrush(Color.FromArgb(165, 243, 252)))
                        g.FillEllipse(dot, s * 0.21f, s * 0.73f, s * 0.055f, s * 0.055f);
                }
            }

            Bitmap result = new Bitmap(size, size, PixelFormat.Format32bppArgb);
            using (Graphics g2 = Graphics.FromImage(result))
            {
                g2.SmoothingMode = SmoothingMode.AntiAlias;
                g2.InterpolationMode = InterpolationMode.HighQualityBicubic;
                g2.DrawImage(hi, 0, 0, size, size);
            }
            hi.Dispose();
            return result;
        }

        private static void DrawSparkle(Graphics g, float cx, float cy, float outer, float inner, Color color)
        {
            PointF[] pts = new PointF[]
            {
                new PointF(cx, cy - outer),
                new PointF(cx + inner, cy - inner),
                new PointF(cx + outer, cy),
                new PointF(cx + inner, cy + inner),
                new PointF(cx, cy + outer),
                new PointF(cx - inner, cy + inner),
                new PointF(cx - outer, cy),
                new PointF(cx - inner, cy - inner)
            };
            using (SolidBrush b = new SolidBrush(color))
                g.FillPolygon(b, pts);
        }

        private static GraphicsPath Rounded(Rectangle rect, int radius)
        {
            GraphicsPath path = new GraphicsPath();
            int d = radius * 2;
            path.AddArc(rect.X, rect.Y, d, d, 180, 90);
            path.AddArc(rect.Right - d, rect.Y, d, d, 270, 90);
            path.AddArc(rect.Right - d, rect.Bottom - d, d, d, 0, 90);
            path.AddArc(rect.X, rect.Bottom - d, d, d, 90, 90);
            path.CloseFigure();
            return path;
        }
    }
}
