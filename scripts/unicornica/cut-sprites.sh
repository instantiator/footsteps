#!/usr/bin/env bash
# Cuts Unicornica's caricature sprite sheets into their parts. Each part is one opaque blob on the sheet's
# transparent background, so it is cut by its own mask (parts' boxes overlap), and its role is worked out from where
# it lies: the sheets are laid out roughly as the creature is put together.
set -euo pipefail

usage() {
  cat <<'USAGE'
Usage: scripts/unicornica/cut-sprites.sh <illustrations-dir> <out-dir>

Reads the 006.00.03 sheets from <illustrations-dir> and writes <out-dir>/<creature>/<role>.webp,
plus the still puppies as <out-dir>/puppy-2.webp and puppy-3.webp. Prints each part's box on
its sheet, scaled to a 1024 px sheet, as "creature role x y w h", for working out offsets.
Bipeds give head-top, head-bottom, arm-left, torso, arm-right, legs; spiders give torso (body
and upper legs), head-top, head-bottom, leg-left, leg-right. Needs ImageMagick 7.
USAGE
}

if [[ "${1:-}" == "-h" || "${1:-}" == "--help" ]]; then usage; exit 0; fi
if [[ $# -ne 2 ]]; then usage >&2; exit 2; fi
command -v magick >/dev/null 2>&1 || { echo "magick is required: brew install imagemagick" >&2; exit 1; }

src=$1 out=$2
# Every sheet is scaled to this width, so all creatures share one pixel density.
readonly SHEET=1024
# Pixels of sheet kept round each blob, and the dilation that brings back its faint anti-aliased edge.
readonly PAD=4 EDGE=Disk:3

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

# Creature name, then the sheet's file name after "006.00.03 - ".
readonly BIPEDS=(
  "reindeer-1 reindeericorn-1-sheet.png"
  "reindeer-2 reindeericorn-2-sheet.png"
  "puppy-1 puppycorn-1-sheet.png"
  "dungbeetle dungbeetlecorn-1-sheet.png"
  "dino-1 dinocorn-1-sheet-cyan-red-stripes.png"
  "dino-2 dinocorn-2-sheet-cyan.png"
  "dino-3 dinocorn-3-sheet-yellow.png"
  "kitty kittycorn-1-sheet.png"
)
readonly SPIDERS=(
  "spider-1 spideycorn-1-sheet.png"
  "spider-2 spideycorn-2-sheet.png"
  "spider-3 spideycorn-3-sheet.png"
  "spider-4 spideycorn-4-sheet-special.png"
  "spider-5 spideycorn-5-sheet.png"
)

# Lists the sheet's opaque blobs as "id x y w h area", one per line.
blobs() {
  magick "$1" -alpha extract -threshold 10% -define connected-components:verbose=true \
    -define connected-components:area-threshold=400 -connected-components 8 null: |
    awk '/srgb\(255,255,255\)|gray\(255\)/ {
      sub(":", "", $1); split($2, b, /[x+]/); print $1, b[3], b[4], b[1], b[2], $4
    }'
}

# Names each blob from where it lies, as "role id x y w h".
roles() {
  local kind=$1 file=$2
  if [[ $kind == biped ]]; then
    # Top to bottom: head top, jaw, a row of three (left arm, torso, right arm), legs.
    sort -k3,3n "$file" | awk '
      NR == 1 { print "head-top", $0 } NR == 2 { print "head-bottom", $0 } NR == 6 { print "legs", $0 }
      NR >= 3 && NR <= 5 { print $0 > "/dev/stderr" }' 2>"$file.row"
    sort -k2,2n "$file.row" | awk '{ split("arm-left torso arm-right", r, " "); print r[NR], $0 }'
  else
    # The biggest blob is the body with its upper legs; the rest top to bottom are head, jaw and two lower legs.
    sort -k6,6gr "$file" | awk 'NR == 1 { print "torso", $0 } NR > 1 { print $0 > "/dev/stderr" }' 2>"$file.rest"
    sort -k3,3n "$file.rest" | awk '
      NR == 1 { print "head-top", $0 } NR == 2 { print "head-bottom", $0 } NR > 2 { print $0 > "/dev/stderr" }' \
      2>"$file.legs"
    sort -k2,2n "$file.legs" | awk '{ split("leg-left leg-right", r, " "); print r[NR], $0 }'
  fi
}

# Cuts one sheet into <out>/<creature>/<role>.webp and prints the parts' scaled boxes.
cut_sheet() {
  local creature=$1 sheet=$2 kind=$3 expected=$4
  local width scale
  width=$(magick identify -format '%w' "$sheet")
  scale=$(awk -v w="$width" -v s=$SHEET 'BEGIN { print s / w }')
  blobs "$sheet" >"$work/blobs"
  local count
  count=$(wc -l <"$work/blobs" | tr -d ' ')
  if [[ $count -ne $expected ]]; then
    echo "$sheet: expected $expected parts, found $count" >&2
    exit 1
  fi
  mkdir -p "$out/$creature"
  roles "$kind" "$work/blobs" | while read -r role id x y w h _; do
    local px=$((x - PAD)) py=$((y - PAD)) pw=$((w + 2 * PAD)) ph=$((h + 2 * PAD))
    magick "$sheet" -alpha extract -threshold 10% -define connected-components:keep-ids="$id" \
      -define connected-components:mean-color=true -define connected-components:area-threshold=400 \
      -connected-components 8 -morphology Dilate "$EDGE" "$work/mask.png"
    magick "$sheet" \( +clone -alpha extract "$work/mask.png" -compose multiply -composite \) \
      -alpha off -compose CopyOpacity -composite -crop "${pw}x${ph}+${px}+${py}" +repage \
      -resize "$(awk -v s="$scale" 'BEGIN { print s * 100 }')%" -quality 85 -define webp:alpha-quality=100 \
      "$out/$creature/$role.webp"
    awk -v c="$creature" -v r="$role" -v s="$scale" -v x="$px" -v y="$py" -v w="$pw" -v h="$ph" \
      'BEGIN { printf "%s %s %d %d %d %d\n", c, r, x * s, y * s, w * s, h * s }'
  done
}

for entry in "${BIPEDS[@]}"; do
  read -r creature file <<<"$entry"
  cut_sheet "$creature" "$src/006.00.03 - $file" biped 6
done
for entry in "${SPIDERS[@]}"; do
  read -r creature file <<<"$entry"
  cut_sheet "$creature" "$src/006.00.03 - $file" spider 5
done
# The still puppies are cropped to where they are opaque (their faint edges would defeat -trim), so their boxes are
# just the puppy, for remain visible to measure
for n in 2 3; do
  still="$src/006.00.03 - puppycorn-$n.png"
  box=$(magick "$still" -alpha extract -threshold 10% -format "%@" info:)
  magick "$still" -crop "$box" +repage -quality 85 -define webp:alpha-quality=100 "$out/puppy-$n.webp"
done
