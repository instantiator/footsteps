#!/bin/bash
#
# Makes Unicornica's finale nyan cat and its whooshes:
# - nyan-cat.webp: the cat's 6 frames, cropped from the illustration's white canvas to the box all of them share (so
#   the cat bobs in it), with the white around it made clear;
# - whoosh-near.mp3, whoosh-mid.mp3, whoosh-far.mp3: filtered pink noise, panned left to right, swelling in and
#   out over one crossing of the sky (7, 9 and 12 s), quieter the further away. Placeholders until real ones arrive.
#
# Nyan Cat / Pop Tart Cat character originally created by Christopher Torres (prguitarman) and used as fan-art.
#
# Prerequisites: ImageMagick 7 (magick) and ffmpeg.

set -euo pipefail

usage() {
  cat <<EOF
Usage: scripts/unicornica/nyan-cat.sh <illustrations-dir> <out-dir>

  <illustrations-dir>  holds "006.02.00 - nyan-cat-1-pre-trim.gif"
  <out-dir>            where the cat and whooshes go, e.g. public/games/unicornica/ledge
EOF
}
if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then usage; exit 0; fi
if [[ $# -ne 2 ]]; then usage >&2; exit 2; fi
src=$1 out=$2

# The cat's box across every frame, found by eye: one frame also has a stray pixel far above it
box=260x163+470+308
magick "$src/006.02.00 - nyan-cat-1-pre-trim.gif" -coalesce -crop "$box" +repage \
  -bordercolor white -border 1 -fuzz 6% -fill none -draw "color 0,0 floodfill" -shave 1x1 \
  -set delay 20 -loop 0 -define webp:lossless=true "$out/nyan-cat.webp"

# One crossing's whoosh: seconds long, at a peak volume, panned from left to right as it swells and fades
whoosh() {
  local name=$1 seconds=$2 peak=$3
  local swell="$peak*pow(sin(PI*t/$seconds),2)"
  ffmpeg -v error -y -f lavfi -i "anoisesrc=color=pink:duration=$seconds:amplitude=0.6:seed=7" \
    -af "highpass=f=180,lowpass=f=1400,aphaser=speed=0.6:decay=0.5,aeval=exprs='val(0)*$swell*(1-t/$seconds)|val(0)*$swell*(t/$seconds)':channel_layout=stereo" \
    -c:a libmp3lame -q:a 5 "$out/whoosh-$name.mp3"
}
whoosh near 7 1.0
whoosh mid 9 0.7
whoosh far 12 0.45
