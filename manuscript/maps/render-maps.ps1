param([string]$OutputDirectory = $PSScriptRoot)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$ink = '#213732'
$muted = '#4C635B'
$paper = '#FBF8EE'
$field = '#F1EDDF'
$teal = '#285B52'
$red = '#943D2C'
$blue = '#286584'
$hair = '#D3CAB7'
$outline = '#AB9979'
$rightToLeft = New-Object Drawing.StringFormat
$rightToLeft.FormatFlags = [Drawing.StringFormatFlags]::DirectionRightToLeft
$rightToLeft.Alignment = [Drawing.StringAlignment]::Near
$centered = $rightToLeft.Clone()
$centered.Alignment = [Drawing.StringAlignment]::Center

function Color([string] $hex) {
    [Drawing.ColorTranslator]::FromHtml($hex)
}

function Label([string] $value, [float] $x, [float] $y, [float] $size, [string] $tone, [switch] $Bold, [switch] $Center) {
    $style = if ($Bold) { [Drawing.FontStyle]::Bold } else { [Drawing.FontStyle]::Regular }
    $font = [Drawing.Font]::new('Arial', $size, $style, [Drawing.GraphicsUnit]::Pixel)
    $brush = [Drawing.SolidBrush]::new((Color $tone))
    $start = if ($Center) { $x - 245 } else { $x - 450 }
    $width = if ($Center) { 490 } else { 450 }
    $bounds = [Drawing.RectangleF]::new($start, $y, $width, ($size * 1.7))
    $format = if ($Center) { $centered } else { $rightToLeft }
    $g.DrawString($value, $font, $brush, $bounds, $format)
    $brush.Dispose()
    $font.Dispose()
}

function Rect([float] $x, [float] $y, [float] $w, [float] $h, [string] $tone) {
    $brush = [Drawing.SolidBrush]::new((Color $tone))
    $g.FillRectangle($brush, $x, $y, $w, $h)
    $brush.Dispose()
}

function Points([string] $pairs) {
    foreach ($pair in ($pairs.Trim() -split '\s+')) {
        $xy = $pair.Split(',')
        [Drawing.PointF]::new([float]$xy[0], [float]$xy[1])
    }
}

function PathLine([string] $pairs, [string] $tone, [float] $width, [switch] $Dashed) {
    $pen = [Drawing.Pen]::new((Color $tone), $width)
    $pen.StartCap = [Drawing.Drawing2D.LineCap]::Round
    $pen.EndCap = [Drawing.Drawing2D.LineCap]::Round
    $pen.LineJoin = [Drawing.Drawing2D.LineJoin]::Round
    if ($Dashed) { $pen.DashPattern = [float[]] @(3, 3) }
    $g.DrawLines($pen, [Drawing.PointF[]] @(Points $pairs))
    $pen.Dispose()
}

function Area([string] $pairs, [string] $fill, [string] $stroke, [float] $width) {
    $vertices = [Drawing.PointF[]] @(Points $pairs)
    $brush = [Drawing.SolidBrush]::new((Color $fill))
    $g.FillPolygon($brush, $vertices)
    $brush.Dispose()
    if ($width -gt 0) {
        $pen = [Drawing.Pen]::new((Color $stroke), $width)
        $pen.LineJoin = [Drawing.Drawing2D.LineJoin]::Round
        $g.DrawPolygon($pen, $vertices)
        $pen.Dispose()
    }
}

function Dot([float] $x, [float] $y, [float] $diameter, [string] $tone) {
    $rim = [Drawing.SolidBrush]::new((Color $paper))
    $core = [Drawing.SolidBrush]::new((Color $tone))
    $radius = $diameter / 2
    $g.FillEllipse($rim, $x - $radius - 3, $y - $radius - 3, $diameter + 6, $diameter + 6)
    $g.FillEllipse($core, $x - $radius, $y - $radius, $diameter, $diameter)
    $rim.Dispose()
    $core.Dispose()
}

function Heading([string] $title, [string] $subtitle) {
    $g.Clear((Color $paper))
    Rect 44 135 992 548 $field
    Rect 44 135 992 1 $hair
    Rect 44 682 992 1 $hair
    Rect 1019 36 4 66 $red
    Label $title 1000 28 42 $ink -Bold
    Label $subtitle 1000 86 22 $muted
    Label 'شمال' 100 151 19 $ink -Bold -Center
    PathLine '100,226 100,183' $ink 2.6
    Area '100,181 93,197 107,197' $ink $ink 0
}

function Note([string] $detail) {
    Label 'رسم توضيحي تقريبي' 1022 701 22 $ink -Bold
    Label $detail 1022 735 19 $muted
}

function CitySite([string] $name, [float] $right, [float] $y, [string] $leader, [float] $px, [float] $py, [string] $tone) {
    PathLine $leader '#716752' 1.7
    Dot $px $py 13 $tone
    Label $name $right $y 25 $ink -Bold
}

function DrawMedina {
    Heading 'المدينة العتيقة بتازة' 'الأبواب والمعالم على امتداد الهضبة'
    Area '346,212 433,188 501,215 537,272 546,324 600,358 651,390 679,462 715,507 732,578 678,624 592,640 497,631 413,599 355,542 328,475 302,408 282,336 301,271' '#E7DDC5' $outline 2
    Area '357,249 427,220 481,241 502,282 507,329 537,366 576,400 610,459 641,512 662,573 615,609 530,610 451,583 394,536 376,491 352,427 328,369 310,313' '#D5C3A0' $outline 2
    PathLine '383,222 418,292 416,335 445,397 463,465 500,527 545,591' '#F8F3E6' 8
    PathLine '371,468 461,462 522,468 567,475 622,431 683,445 742,477' '#F8F3E6' 8
    PathLine '683,445 705,456 723,458 742,477' $red 2.8 -Dashed
    CitySite 'باب الريح' 269 208 '272,224 324,224 383,222' 383 222 $teal
    CitySite 'الجامع الأعظم' 269 285 '272,301 327,301 418,292' 418 292 $teal
    CitySite 'قبة السوق ورحبة الزرع' 297 422 '301,439 382,439 463,465' 463 465 $teal
    CitySite 'باب أحرّاش' 291 506 '296,521 411,521 493,496 567,475' 567 475 $teal
    Label 'حي الأندلس' 532 551 23 $muted -Center
    CitySite 'الملاح' 1004 282 '890,298 663,298 564,356 540,393' 540 393 $teal
    CitySite 'مغارة كفان بلغماري' 1004 346 '787,363 714,363 665,394' 665 394 $teal
    CitySite 'باب الجمعة الفوقانية' 1004 406 '787,423 734,423 683,445' 683 445 $red
    CitySite 'باب الجمعة التحتانية' 1004 469 '794,486 770,486 742,477' 742 477 $red
    CitySite 'برج البستيون' 1004 575 '864,591 791,591 711,577' 711 577 $teal
    PathLine '93,646 130,646' $red 2.6 -Dashed
    Label 'درج باب الجمعة' 289 629 21 $muted
    Note 'المواضع منتقاة والمسافات تقريبية'
}

function RegionSite([string] $name, [float] $x, [float] $y, [float] $labelX, [float] $labelY, [string] $tone) {
    Dot $x $y 16 $tone
    Label $name $labelX $labelY 26 $ink -Bold
}

function DrawRegion {
    Heading 'تازة ومحيطها' 'وادي إيناون ومحور فاس–جرسيف وبلدات المقاومة'
    Area '46,276 119,286 192,252 250,266 342,212 421,235 501,190 590,212 657,176 742,201 809,158 930,188 1034,170 1034,378 946,365 848,386 751,357 659,383 570,369 473,391 370,376 280,403 198,380 112,397 46,378' '#DEE5D4' $hair 0
    Area '46,620 119,596 191,605 274,569 360,591 435,555 536,574 624,531 706,550 784,510 858,547 933,521 1034,548 1034,681 46,681' '#E5DFCE' $hair 0
    Label 'مقدّمة الريف' 370 293 33 '#40594B' -Bold
    Label 'الأطلس المتوسط' 535 607 33 '#5F5846' -Bold
    PathLine '117,544 194,525 258,515 319,508 409,497 476,500 567,481 650,479 739,474 826,466 948,461 997,451' $outline 3.1 -Dashed
    PathLine '645,481 655,446 669,405 664,368 685,322 710,299 735,280 752,263' '#A38F76' 2.4 -Dashed
    PathLine '628,466 583,451 538,468 507,449 476,473 431,462 392,482 355,467 310,477 266,463 202,473 170,452' $blue 4
    Area '168,452 181,454 175,463' $blue $blue 0
    Label 'وادي إيناون' 449 425 23 $blue -Bold
    Label 'نحو سبو' 192 407 19 $blue
    RegionSite 'فاس' 117 544 151 553 $teal
    RegionSite 'وادي أمليل' 476 500 526 516 $teal
    RegionSite 'تازة' 646 480 700 487 $teal
    RegionSite 'جرسيف' 948 461 998 470 $teal
    RegionSite 'بورد' 566 281 578 237 $red
    RegionSite 'أكنول' 685 322 675 288 $red
    RegionSite 'تيزي وسلي' 752 263 899 220 $red
    PathLine '753,263 770,244' '#716752' 1.35
    Dot 752 263 16 $red
    PathLine '810,613 853,613' $outline 3.1 -Dashed
    Label 'محور ربط تقريبي' 1008 596 20 $muted
    Dot 837 650 13 $red
    Label 'من مواقع أكتوبر 1955' 1008 634 20 $muted
    Note 'المسالك ومعالم التضاريس مبسّطة'
}

function Render([string] $name, [scriptblock] $draw) {
    $bitmap = [Drawing.Bitmap]::new(2160, 1560)
    $g = [Drawing.Graphics]::FromImage($bitmap)
    try {
        $g.ScaleTransform(2, 2)
        $g.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
        $g.TextRenderingHint = [Drawing.Text.TextRenderingHint]::AntiAliasGridFit
        & $draw
        $bitmap.Save((Join-Path $OutputDirectory $name), [Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $g.Dispose()
        $bitmap.Dispose()
    }
}

[void][IO.Directory]::CreateDirectory($OutputDirectory)
Render 'taza-medina.png' { DrawMedina }
Render 'taza-region.png' { DrawRegion }
$centered.Dispose()
$rightToLeft.Dispose()
