# Generates the four PNG icons required by manifest.json (Windows PowerShell 5.1+).
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$outDir = Join-Path $root 'icons'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

function New-Icon([int]$size) {
    $bmp = New-Object System.Drawing.Bitmap($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

    $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.Point(0, 0)),
        (New-Object System.Drawing.Point($size, $size)),
        [System.Drawing.Color]::FromArgb(255, 7, 89, 133),
        [System.Drawing.Color]::FromArgb(255, 2, 132, 199)
    )
    $g.FillRectangle($brush, 0, 0, $size, $size)

    # Shield outline + check mark scaled to icon size
    $s = [double]$size / 128.0
    $shield = New-Object System.Drawing.Drawing2D.GraphicsPath
    $pts = @(
        (New-Object System.Drawing.PointF((64 * $s), (16 * $s))),
        (New-Object System.Drawing.PointF((22 * $s), (32 * $s))),
        (New-Object System.Drawing.PointF((22 * $s), (66 * $s))),
        (New-Object System.Drawing.PointF((34 * $s), (94 * $s))),
        (New-Object System.Drawing.PointF((64 * $s), (112 * $s))),
        (New-Object System.Drawing.PointF((94 * $s), (94 * $s))),
        (New-Object System.Drawing.PointF((106 * $s), (66 * $s))),
        (New-Object System.Drawing.PointF((106 * $s), (32 * $s)))
    )
    $shield.AddPolygon($pts)
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 224, 242, 254), [Math]::Max(2, 6 * $s))
    $g.DrawPath($pen, $shield)

    $checkPen = New-Object System.Drawing.Pen([System.Drawing.Color]::White, [Math]::Max(2, 8 * $s))
    $checkPen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $checkPen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $checkPen.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $g.DrawLines($checkPen, @(
        (New-Object System.Drawing.PointF((44 * $s), (66 * $s))),
        (New-Object System.Drawing.PointF((58 * $s), (80 * $s))),
        (New-Object System.Drawing.PointF((86 * $s), (50 * $s)))
    ))

    $path = Join-Path $outDir ("icon$size.png")
    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose(); $brush.Dispose(); $pen.Dispose(); $checkPen.Dispose(); $shield.Dispose()
    Write-Host "Created $path"
}

foreach ($s in @(16, 32, 48, 128)) { New-Icon $s }
