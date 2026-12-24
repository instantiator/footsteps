#!/bin/bash
#
# Makes Unicornica's finale nyan cat and its swoosh:
# - nyan-cat.webp: the cat's 6 frames, cropped from the illustration's white canvas to the box all of them share (so
#   the cat bobs in it), with the white around it made clear;
# - swoosh.mp3: the swoosh each cat sets off with, from AleXZavesa's on Freesound
#   (https://freesound.org/people/AleXZavesa/sounds/854088/).
#
# Nyan Cat / Pop Tart Cat character originally created by Christopher Torres (prguitarman) and used as fan-art.
#
# Prerequisites: ImageMagick 7 (magick) and ffmpeg.

set -euo pipefail

usage() {
  cat <<EOF
Usage: scripts/unicornica/nyan-cat.sh <illustrations-dir> <out-dir>

  <illustrations-dir>  holds "006.02.00 - nyan-cat-1-pre-trim.gif" and "006.02.00 - swoosh.wav"
  <out-dir>            where the cat and swoosh go, e.g. public/games/unicornica/ledge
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

ffmpeg -v error -y -i "$src/006.02.00 - swoosh.wav" -c:a libmp3lame -q:a 4 "$out/swoosh.mp3"
