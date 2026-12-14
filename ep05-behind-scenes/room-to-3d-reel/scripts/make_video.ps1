<#
.SYNOPSIS
  Join numbered PNG frames + voice-over audio into a vertical 1080x1920 H.264 MP4
  normalized to -16 LUFS (voice only, no background music).

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File scripts\make_video.ps1 -Frames .\frames -Audio .\vo.wav -Out .\episode.mp4
#>
[CmdletBinding()]
param(
    [string]$Frames = "",
    [string]$Pattern = "frame_%04d.png",
    [string]$Audio = "",
    [string]$Out = "episode.mp4",
    [int]$Fps = 24,
    [int]$Width = 1080,
    [int]$Height = 1920,
    [double]$Offset = 0.05,
    [int]$Crf = 18,
    [double]$Lufs = -16,
    [double]$Tp = -1.5,
    [switch]$Help,
    [Parameter(ValueFromRemainingArguments = $true)]
    [string[]]$ExtraArgs
)

$ErrorActionPreference = "Stop"

function Show-Usage {
    @"
Usage:
  make_video.ps1 -Frames <dir> -Audio <file> [options]

Required:
  -Frames <dir>      Directory containing numbered PNG frames (e.g. frame_0001.png)
  -Audio <file>      Voice-over WAV/MP3/M4A file (voice only, no music)

Options:
  -Out <file>        Output MP4 path (default: episode.mp4)
  -Pattern <fmt>     Frame printf pattern (default: frame_%04d.png)
  -Fps <num>         Frame rate matching Blender render (default: 24)
  -Width <px>        Output width in pixels (default: 1080)
  -Height <px>       Output height in pixels (default: 1920)
  -Offset <sec>      Voice start offset in seconds (default: 0.05)
  -Crf <num>         H.264 CRF quality; 18=master, 26=phone (default: 18)
  -Lufs <num>        Target integrated loudness in LUFS (default: -16)
  -Tp <num>          Target true peak ceiling in dBTP (default: -1.5)
  -Help              Show this help message and exit

Example:
  .\scripts\make_video.ps1 -Frames .\frames -Audio .\vo.wav -Out .\episode.mp4
"@ | Write-Output
}

if ($Help -or ($ExtraArgs -contains "--help") -or ($ExtraArgs -contains "-h")) {
    Show-Usage
    exit 0
}

if (-not $Frames -or -not $Audio) {
    Write-Error "Both -Frames and -Audio are required. Run with -Help for usage."
    exit 2
}

if (-not (Get-Command ffmpeg -ErrorAction SilentlyContinue)) {
    Write-Error "ffmpeg not found on PATH. Install with 'winget install Gyan.FFmpeg' and open a new PowerShell window."
    exit 1
}

if (-not (Test-Path -Path $Frames -PathType Container)) {
    Write-Error "Frames directory not found: $Frames"
    exit 1
}

if (-not (Test-Path -Path $Audio -PathType Leaf)) {
    Write-Error "Audio file not found: $Audio"
    exit 1
}

$outParent = Split-Path -Parent $Out
if ($outParent -and -not (Test-Path $outParent)) {
    New-Item -ItemType Directory -Force -Path $outParent | Out-Null
}

$inputPattern = Join-Path $Frames $Pattern
$vf = "scale=${Width}:${Height}:force_original_aspect_ratio=decrease,pad=${Width}:${Height}:(ow-iw)/2:(oh-ih)/2,setsar=1"
$af = "loudnorm=I=${Lufs}:TP=${Tp}:LRA=7,aresample=48000,aformat=channel_layouts=stereo,apad"

& ffmpeg -y -v error -stats `
    -thread_queue_size 64 -framerate $Fps -i $inputPattern `
    -itsoffset $Offset -i $Audio `
    -vf $vf -af $af `
    -map 0:v:0 -map 1:a:0 `
    -c:v libx264 -profile:v high -crf $Crf -pix_fmt yuv420p `
    -c:a aac -b:a 192k `
    -shortest -movflags +faststart `
    $Out

if ($LASTEXITCODE -ne 0) {
    exit $LASTEXITCODE
}

Write-Output "Created: $Out"
if (Get-Command ffprobe -ErrorAction SilentlyContinue) {
    & ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate -show_entries format=duration,size -of default=noprint_wrappers=1 $Out
}
$ebur = & ffmpeg -hide_banner -i $Out -af "ebur128=peak=true" -f null - 2>&1
$ebur | Select-String -Pattern "^\s+(I|Peak):" | Select-Object -Last 2 | ForEach-Object { $_.Line }
