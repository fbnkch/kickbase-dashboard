param([Parameter(Mandatory=$true)][string]$Path)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
# Original K monogram at native icon sizes for the taskbar and Explorer.
$sizes = @(16, 20, 24, 32, 40, 48, 64, 128, 256)
$writer = New-Object System.IO.BinaryWriter ([IO.File]::Create($Path))
try {
  $writer.Write([uint16]0)
  $writer.Write([uint16]1)
  $writer.Write([uint16]$sizes.Count)
  $offset = 6 + 16 * $sizes.Count
  $images = New-Object 'System.Collections.Generic.List[byte[]]'
  foreach ($size in $sizes) {
    $bmp = [Drawing.Bitmap]::new($size,$size)
    $g = [Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.ScaleTransform($size / 128.0, $size / 128.0)
    $shape = [Drawing.Drawing2D.GraphicsPath]::new()
    $shape.AddArc(2,2,36,36,180,90)
    $shape.AddArc(90,2,36,36,270,90)
    $shape.AddArc(90,90,36,36,0,90)
    $shape.AddArc(2,90,36,36,90,90)
    $shape.CloseFigure()
    $dark = [Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(20,21,24))
    $green = [Drawing.SolidBrush]::new([Drawing.Color]::FromArgb(32,220,136))
    $g.FillPath($dark,$shape)
    $g.FillPolygon([Drawing.Brushes]::White,[Drawing.Point[]]@('37,24','58,24','46,104','25,104'))
    $g.FillPolygon($green,[Drawing.Point[]]@('80,24','106,24','72,63','96,104','71,104','50,63'))
    $stream = [IO.MemoryStream]::new()
    $bmp.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
    $bytes = $stream.ToArray()
    $images.Add($bytes)
    $writer.Write([byte]($size % 256))
    $writer.Write([byte]($size % 256))
    $writer.Write([uint16]0)
    $writer.Write([uint16]1)
    $writer.Write([uint16]32)
    $writer.Write([int]$bytes.Length)
    $writer.Write([int]$offset)
    $offset += $bytes.Length
    $stream.Dispose()
    $g.Dispose()
    $shape.Dispose()
    $dark.Dispose()
    $green.Dispose()
    $bmp.Dispose()
  }
  foreach ($bytes in $images) { $writer.Write([byte[]]$bytes) }
} finally { $writer.Dispose() }
