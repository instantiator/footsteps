#!/usr/bin/env bash
# Makes Unicornica's NPC voices from the 006.03.00 recordings: each one trimmed of its leading and trailing silence
# (keeping a breath either side, so no word is clipped) and encoded as MP3, which every browser plays.
set -euo pipefail

usage() {
  cat <<'USAGE'
Usage: scripts/unicornica/voices.sh <illustrations-dir> <out-dir>

Reads the 006.03.00 recordings from <illustrations-dir> and writes <out-dir>/<voice>.mp3,
printing each one's length before and after trimming. Needs ffmpeg.
USAGE
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then usage; exit 0; fi
if [[ $# -ne 2 ]]; then usage >&2; exit 2; fi
command -v ffmpeg >/dev/null 2>&1 || { echo "ffmpeg is required: brew install ffmpeg" >&2; exit 1; }

src=$1 out=$2

# Voice name, then the recording's file name after "006.03.00 - ".
readonly VOICES=(
  "reindeer-1 reindeericorns.m4a"
  "puppy-1 puppycorn.m4a"
  "dungbeetle dungbeetlecorn.m4a"
  "spider-guide spideycorn-1-intro.m4a"
  "spider-avery spideycorn-2-avery.m4a"
  "spider-eden spideycorn-3-eden.m4a"
  "spider-ernie spideycorn-4-ernie.m4a"
  "spider-twins spideycorn-5-twins.m4a"
  "dino-cyan dinocorn.m4a"
  "kitty-well kittycorn-1.m4a"
  "kitty-dominoes kittycorn-2.m4a"
  "crumbles crumbles.m4a"
)
# Quieter than this counts as silence, as does a blip (a click) shorter than start_duration; start_silence of it is kept at each end.
readonly TRIM="silenceremove=start_periods=1:start_threshold=-45dB:start_duration=0.1:start_silence=0.08"

duration() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }

for f in "${VOICES[@]}"; do
  [[ -f "$src/006.03.00 - ${f#* }" ]] || { echo "missing: $src/006.03.00 - ${f#* }" >&2; exit 1; }
done
mkdir -p "$out"
for entry in "${VOICES[@]}"; do
  read -r voice file <<<"$entry"
  in="$src/006.03.00 - $file"
  ffmpeg -v error -y -i "$in" -af "$TRIM,areverse,$TRIM,areverse" -map_metadata -1 -c:a libmp3lame -q:a 3 "$out/$voice.mp3"
  printf '%s %.2f -> %.2f\n' "$voice" "$(duration "$in")" "$(duration "$out/$voice.mp3")"
done
