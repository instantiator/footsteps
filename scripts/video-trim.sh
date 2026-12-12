#!/usr/bin/env bash
# Trims a clip to a small, web-friendly H.264 MP4 (640 wide, faststart).
set -euo pipefail

usage() {
  cat <<'USAGE'
Usage: scripts/video-trim.sh <in> <out.mp4> <start> <seconds>

Keeps <seconds> starting at <start> (seconds or HH:MM:SS), scales to 640 wide and
encodes H.264 (+ AAC 96k when the source has audio) with +faststart.
USAGE
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then usage; exit 0; fi
if [[ $# -ne 4 ]]; then usage >&2; exit 2; fi
if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "ffmpeg is required: brew install ffmpeg | apt install ffmpeg | winget install ffmpeg" >&2
  exit 1
fi

in=$1 out=$2 start=$3 seconds=$4

ffmpeg -y -v error -ss "$start" -t "$seconds" -i "$in" \
  -vf "scale=640:-2" \
  -c:v libx264 -crf 28 -preset slow -profile:v main -pix_fmt yuv420p \
  -c:a aac -b:a 96k -movflags +faststart "$out"
