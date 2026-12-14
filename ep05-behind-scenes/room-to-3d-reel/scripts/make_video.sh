#!/usr/bin/env bash
# Join numbered PNG frames + voice-over audio into a vertical 1080x1920 H.264 MP4
# normalized to -16 LUFS (voice only, no background music).
set -euo pipefail

FRAMES_DIR=""
PATTERN="frame_%04d.png"
AUDIO=""
OUT="episode.mp4"
FPS="24"
WIDTH="1080"
HEIGHT="1920"
OFFSET="0.05"
CRF="18"
LUFS="-16"
TP="-1.5"

usage() {
  cat <<'EOF'
Usage:
  make_video.sh --frames <dir> --audio <file> [options]

Required:
  --frames <dir>      Directory containing numbered PNG frames (e.g. frame_0001.png)
  --audio <file>      Voice-over WAV/MP3/M4A file (voice only, no music)

Options:
  --out <file>        Output MP4 path (default: episode.mp4)
  --pattern <fmt>     Frame printf pattern (default: frame_%04d.png)
  --fps <num>         Frame rate matching Blender render (default: 24)
  --width <px>        Output width in pixels (default: 1080)
  --height <px>       Output height in pixels (default: 1920)
  --offset <sec>      Voice start offset in seconds (default: 0.05)
  --crf <num>         H.264 CRF quality; 18=master, 26=phone (default: 18)
  --lufs <num>        Target integrated loudness in LUFS (default: -16)
  --tp <num>          Target true peak ceiling in dBTP (default: -1.5)
  -h, --help          Show this help message and exit

Example:
  bash scripts/make_video.sh --frames ./frames --audio ./vo.wav --out ./episode.mp4
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --frames)  FRAMES_DIR="${2:-}"; shift 2 ;;
    --pattern) PATTERN="${2:-}"; shift 2 ;;
    --audio)   AUDIO="${2:-}"; shift 2 ;;
    --out)     OUT="${2:-}"; shift 2 ;;
    --fps)     FPS="${2:-}"; shift 2 ;;
    --width)   WIDTH="${2:-}"; shift 2 ;;
    --height)  HEIGHT="${2:-}"; shift 2 ;;
    --offset)  OFFSET="${2:-}"; shift 2 ;;
    --crf)     CRF="${2:-}"; shift 2 ;;
    --lufs)    LUFS="${2:-}"; shift 2 ;;
    --tp)      TP="${2:-}"; shift 2 ;;
    -h|--help) usage; exit 0 ;;
    *) echo "ERROR: Unknown argument: $1" >&2; usage >&2; exit 2 ;;
  esac
done

if [[ -z "$FRAMES_DIR" || -z "$AUDIO" ]]; then
  echo "ERROR: Both --frames and --audio are required." >&2
  usage >&2
  exit 2
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "ERROR: ffmpeg not found on PATH. Install FFmpeg first." >&2
  exit 1
fi

if [[ ! -d "$FRAMES_DIR" ]]; then
  echo "ERROR: Frames directory not found: $FRAMES_DIR" >&2
  exit 1
fi

if [[ ! -f "$AUDIO" ]]; then
  echo "ERROR: Audio file not found: $AUDIO" >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"

VF="scale=${WIDTH}:${HEIGHT}:force_original_aspect_ratio=decrease,pad=${WIDTH}:${HEIGHT}:(ow-iw)/2:(oh-ih)/2,setsar=1"
AF="loudnorm=I=${LUFS}:TP=${TP}:LRA=7,aresample=48000,aformat=channel_layouts=stereo,apad"

ffmpeg -y -v error -stats \
  -thread_queue_size 64 -framerate "$FPS" -i "${FRAMES_DIR}/${PATTERN}" \
  -itsoffset "$OFFSET" -i "$AUDIO" \
  -vf "$VF" -af "$AF" \
  -map 0:v:0 -map 1:a:0 \
  -c:v libx264 -profile:v high -crf "$CRF" -pix_fmt yuv420p \
  -c:a aac -b:a 192k \
  -shortest -movflags +faststart \
  "$OUT"

echo "Created: $OUT"
if command -v ffprobe >/dev/null 2>&1; then
  ffprobe -v error -show_entries stream=codec_name,width,height,r_frame_rate -show_entries format=duration,size -of default=noprint_wrappers=1 "$OUT"
fi
ffmpeg -hide_banner -i "$OUT" -af ebur128=peak=true -f null - 2>&1 | grep -E "^[[:space:]]+(I|Peak):" | tail -2 || true
