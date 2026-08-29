Add-Type -AssemblyName System.Drawing

$projectRoot = Split-Path -Parent $PSScriptRoot
$resRoot = Join-Path $projectRoot "android\app\src\main\res"

function New-AteaIcon {
    param(
        [Parameter(Mandatory)] [int] $Size,
        [Parameter(Mandatory)] [string] $Path,
        [switch] $ForegroundOnly,
        [switch] $Round
    )

    $bitmap = New-Object System.Drawing.Bitmap $Size, $Size
    $graphics = [System.Drawing.Graphics]::FromImage($bitmap)
    $graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $graphics.Clear([System.Drawing.Color]::Transparent)
    $graphics.ScaleTransform($Size / 256, $Size / 256)

    if (-not $ForegroundOnly) {
        $background = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#111110"))
        if ($Round) {
            $graphics.FillEllipse($background, 0, 0, 256, 256)
        }
        else {
            $graphics.FillRectangle($background, 0, 0, 256, 256)
        }
        $background.Dispose()
    }

    $bronze = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml("#C4A87A")), 18
    $bronze.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $bronze.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $bronze.LineJoin = [System.Drawing.Drawing2D.LineJoin]::Round
    $graphics.DrawLines($bronze, @(
        (New-Object System.Drawing.PointF 56, 194),
        (New-Object System.Drawing.PointF 128, 58),
        (New-Object System.Drawing.PointF 200, 194)
    ))

    $ivory = New-Object System.Drawing.Pen ([System.Drawing.ColorTranslator]::FromHtml("#F0ECE4")), 9
    $ivory.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $ivory.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $graphics.DrawLine($ivory, 81, 164, 175, 164)
    $graphics.DrawLine($ivory, 92, 143, 164, 143)
    $graphics.DrawLine($ivory, 103, 122, 153, 122)
    $ivoryBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml("#F0ECE4"))
    $graphics.FillEllipse($ivoryBrush, 123, 53, 10, 10)

    $directory = Split-Path -Parent $Path
    New-Item -ItemType Directory -Force -Path $directory | Out-Null
    $bitmap.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)

    $ivoryBrush.Dispose()
    $ivory.Dispose()
    $bronze.Dispose()
    $graphics.Dispose()
    $bitmap.Dispose()
}

$densities = @{
    "mipmap-mdpi" = 48
    "mipmap-hdpi" = 72
    "mipmap-xhdpi" = 96
    "mipmap-xxhdpi" = 144
    "mipmap-xxxhdpi" = 192
}

foreach ($entry in $densities.GetEnumerator()) {
    $directory = Join-Path $resRoot $entry.Key
    New-AteaIcon -Size $entry.Value -Path (Join-Path $directory "ic_launcher.png")
    New-AteaIcon -Size $entry.Value -Path (Join-Path $directory "ic_launcher_round.png") -Round
    New-AteaIcon -Size ($entry.Value * 2) -Path (Join-Path $directory "ic_launcher_foreground.png") -ForegroundOnly
}

New-AteaIcon -Size 512 -Path (Join-Path $projectRoot "public\brand\atea-mark-512.png")
