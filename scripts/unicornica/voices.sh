#!/usr/bin/env bash
# Makes Unicornica's NPC voices from the 006.03.00 recordings: each one trimmed of its leading and trailing silence
# (keeping a tenth of a second either side, so no word is clipped), brought up to LOUDNESS so speech stands out over
# the game's music, and encoded as MP3, which every browser plays.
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

# Voice name, then the recording's file name after "006.03.00 - ", then optionally the seconds to keep past the speech's
# detected end, for a soft last sound shorter than MIN_SPEECH that would otherwise be cut as a click.
readonly VOICES=(
  "reindeer-1 reindeericorns.m4a"
  "puppy-1 puppycorn.m4a"
  "dungbeetle dungbeetlecorn.m4a 0.4"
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
# Peaks quieter than NOISE count as silence: the recordings' room noise sits near -57 dB RMS, so -40 dB peak sits clear
# of it and of the low breaths and lip clicks either side of the speech, while every word onset is louder.
readonly NOISE=-40dB
# Sound shorter than MIN_SPEECH between silences is a blip (a click), not speech; PAD of the recording is kept either side
# of the speech, so no soft word ending is clipped.
readonly MIN_SPEECH=0.1 PAD=0.1
# The speech's loudness: the game's music runs from -16 to -11 LUFS, so -14 LUFS puts the voices level with its louder
# tracks, and a -1.5 dB true peak leaves room for the MP3 encoding.
readonly LOUDNESS="I=-14:TP=-1.5:LRA=11"

duration() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }

# Prints the loudnorm filter that brings audio, after the filters given, to LOUDNESS: a first pass measures it, so the
# second can apply one steady gain where the peaks allow it.
loudness() {
  ffmpeg -hide_banner -nostats -i "$1" -af "$2,loudnorm=$LOUDNESS:print_format=json" -f null - 2>&1 |
    awk -v target="$LOUDNESS" -F'"' '
      /"input_i"/ { i = $4 } /"input_tp"/ { tp = $4 } /"input_lra"/ { lra = $4 } /"input_thresh"/ { th = $4 }
      /"target_offset"/ { off = $4 }
      END { printf "loudnorm=%s:measured_I=%s:measured_TP=%s:measured_LRA=%s:measured_thresh=%s:offset=%s:linear=true\n", target, i, tp, lra, th, off }'
}

# Prints the atrim filter that keeps a recording's speech, from its first to its last sound of at least MIN_SPEECH, plus
# PAD, and the extra seconds given (default 0) at the end.
speech_trim() {
  ffmpeg -hide_banner -nostats -i "$1" -af "silencedetect=noise=$NOISE:d=$MIN_SPEECH" -f null - 2>&1 |
    awk -v dur="$(duration "$1")" -v min="$MIN_SPEECH" -v pad="$PAD" -v extra="${2:-0}" '
      function sound(to) { if (to - from >= min) { if (!found++) first = from; last = to } }
      /silence_start:/ { sound($NF + 0); quiet = 1 }
      /silence_end:/ { sub(/.*silence_end: /, ""); from = $1 + 0; quiet = 0 }
      END {
        if (!quiet) sound(dur + 0)
        if (!found) { print "no speech found" > "/dev/stderr"; exit 1 }
        start = first - pad; end = last + pad + extra
        printf "atrim=start=%.3f:end=%.3f\n", (start < 0 ? 0 : start), (end > dur ? dur : end)
      }'
}

for f in "${VOICES[@]}"; do
  read -r _ file _ <<<"$f"
  [[ -f "$src/006.03.00 - $file" ]] || { echo "missing: $src/006.03.00 - $file" >&2; exit 1; }
done
mkdir -p "$out"
for entry in "${VOICES[@]}"; do
  read -r voice file extra <<<"$entry"
  in="$src/006.03.00 - $file"
  trim="$(speech_trim "$in" "${extra:-0}"),asetpts=PTS-STARTPTS"
  ffmpeg -v error -y -i "$in" -af "$trim,$(loudness "$in" "$trim")" -map_metadata -1 -ar 44100 -c:a libmp3lame -q:a 3 "$out/$voice.mp3"
  printf '%s %.2f -> %.2f\n' "$voice" "$(duration "$in")" "$(duration "$out/$voice.mp3")"
done
