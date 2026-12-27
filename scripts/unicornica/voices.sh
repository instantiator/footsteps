#!/usr/bin/env bash
# Makes Unicornica's NPC voices from the 006.03.00 recordings: each one trimmed of its leading and trailing silence
# (keeping a quarter of a second either side, so no word is clipped), balanced and brought up to the title music's
# loudness, and encoded as MP3, which every browser plays.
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
# of the speech, so no soft first or last word is clipped. Only the ends are trimmed: pauses inside the speech stay.
readonly MIN_SPEECH=0.1 PAD=0.25
# The speech's loudness, in LUFS: level with the title music (Magic Trifle's music-1.mp3, -11.3 LUFS).
readonly LOUDNESS=-11.3
# Balancing, for quality rather than hard limiting: each recording is first brought to LEVEL (LUFS) with one steady
# gain, so the same COMPRESSOR settings suit them all; it gently evens out loud and soft words, without pumping, before
# a second steady gain brings it to LOUDNESS. The limiter only catches the odd peak, below -2 dB, as MP3 encoding adds about a decibel to the peaks.
readonly LEVEL=-20
# The recordings' room noise is mostly rumble below the voices: a steep 90 Hz high-pass takes it down by about 15 dB,
# and a light, tracking FFT denoise a few more, so bringing the speech up doesn't bring up a hiss. Neither cuts words.
readonly CLEAN="highpass=f=90,highpass=f=90,afftdn=nr=12:nf=-70:tn=1"
readonly COMPRESSOR="acompressor=threshold=-30dB:ratio=4:attack=10:release=250:knee=6"
readonly LIMITER="alimiter=limit=0.79:attack=5:release=80:level=false"

duration() { ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"; }

# Prints the steady gain that brings audio, after the filters given, to a loudness in LUFS.
gain_to() {
  ffmpeg -hide_banner -nostats -i "$1" -af "$2,ebur128" -f null - 2>&1 |
    awk -v target="$3" '/^ *I:/ { i = $2 } END { printf "volume=%.2fdB\n", target - i }'
}

# Prints the filters that balance audio, after the filters given, and bring it to LOUDNESS. The limiter takes a little
# loudness off the peaks, so a second measurement, after it, makes up the difference.
loudness() {
  local balanced first
  balanced="$2,$CLEAN,$(gain_to "$1" "$2,$CLEAN" "$LEVEL"),$COMPRESSOR"
  first="$balanced,$(gain_to "$1" "$balanced" "$LOUDNESS")"
  printf '%s,%s,%s\n' "$first" "$(gain_to "$1" "$first,$LIMITER" "$LOUDNESS")" "$LIMITER"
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
  ffmpeg -v error -y -i "$in" -af "$(loudness "$in" "$trim")" -map_metadata -1 -ar 44100 -c:a libmp3lame -q:a 2 "$out/$voice.mp3"
  printf '%s %.2f -> %.2f\n' "$voice" "$(duration "$in")" "$(duration "$out/$voice.mp3")"
done
