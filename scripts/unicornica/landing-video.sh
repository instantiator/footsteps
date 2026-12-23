#!/usr/bin/env bash
# Draws Unicornica's landing video frame by frame: stars, a pan right until the planet is centred far away, then a
# flight towards it until it is bigger than the screen, with the stars held still.
set -euo pipefail

usage() {
  cat <<'USAGE'
Usage: scripts/unicornica/landing-video.sh <planet.png> <out.mp4>

<planet.png> is a square picture of the planet on a transparent background. Writes a
15 s, 1280x720, 25 fps H.264 MP4 (no audio, faststart). Needs ImageMagick and ffmpeg.
USAGE
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then usage; exit 0; fi
if [[ $# -ne 2 ]]; then usage >&2; exit 2; fi
for tool in magick ffmpeg; do
  command -v "$tool" >/dev/null 2>&1 || { echo "$tool is required: brew install imagemagick ffmpeg" >&2; exit 1; }
done

planet=$1 out=$2
readonly W=1280 H=720 FPS=25 SECONDS_LONG=15
# The pan: the view moves PAN px right between PAN_START and PAN_END seconds, eased in and out.
readonly PAN=640 PAN_START=0.5 PAN_END=3.5
# The approach: the planet's picture is SIZE0 px wide at PAN_END and doubles every DOUBLING seconds; its globe (about
# 60% of the picture) passes the screen's width at about 11.7 s.
readonly SIZE0=20 DOUBLING=1.2

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# A fixed star field one pan wider than the screen: faint dust, plus fewer, brighter, softer stars.
magick -size $((W + PAN))x$H xc:black -seed 6 +noise Random -channel R -separate +channel \
  -threshold 99.85% -blur 0x0.4 "$work/dust.png"
magick -size $((W + PAN))x$H xc:black -seed 11 +noise Random -channel R -separate +channel \
  -threshold 99.97% -morphology Dilate Disk:1 -blur 0x1 "$work/bright.png"
magick "$work/dust.png" -evaluate multiply 0.6 "$work/bright.png" -compose screen -composite "$work/stars.png"

frames=$((FPS * SECONDS_LONG))
for ((n = 0; n < frames; n++)); do
  # x: how far the view has panned; size: the planet's picture width; px: the planet's centre on screen.
  read -r x size px < <(awk -v t="$(awk -v n=$n -v f=$FPS 'BEGIN { print n / f }')" \
    -v pan=$PAN -v ps=$PAN_START -v pe=$PAN_END -v s0=$SIZE0 -v d=$DOUBLING -v w=$W 'BEGIN {
      p = (t - ps) / (pe - ps); p = p < 0 ? 0 : (p > 1 ? 1 : p)
      x = int(pan * (1 - cos(p * 3.14159265)) / 2)
      size = t < pe ? s0 : s0 * 2 ^ ((t - pe) / d)
      print x, size, w / 2 + pan - x
    }')
  magick "$work/stars.png" -crop "${W}x${H}+${x}+0" +repage -colorspace sRGB \
    \( "$planet" -virtual-pixel transparent -set option:distort:viewport "${W}x${H}+0+0" \
       -distort SRT "%[fx:w/2],%[fx:h/2] %[fx:$size/w] 0 $px,$((H / 2))" \) \
    -compose over -composite "$work/$(printf '%04d' $n).png"
done

ffmpeg -y -v error -framerate $FPS -i "$work/%04d.png" -c:v libx264 -crf 24 -preset slow -pix_fmt yuv420p \
  -movflags +faststart "$out"
