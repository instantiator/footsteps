#!/usr/bin/env bash
# Turns a video into transparent web assets: <stem>.webm (VP9 alpha), <stem>.mov
# (HEVC alpha, macOS only, for Safari) and <stem>.webp (poster of the first frame).
set -euo pipefail

usage() {
  cat <<'USAGE'
Usage: scripts/video-alpha.sh <in> <out-stem> [options]

  --key green|blue|<hex>  Key out a flat colour with ffmpeg chromakey (+ despill).
  --matte rembg|rvm       Remove the background with a matting tool (default: rembg).
  --model <name>          rembg model, eg. u2net_human_seg (people only).
  --keep-alpha            Source already has alpha (ProRes 4444, PNG sequence
                          pattern, WebM alpha): re-encode only, no matting.
  -h, --help              Show this help.

<in> is any file ffmpeg reads, or an image-sequence pattern such as frames/%04d.png.
rembg:  pip install "rembg[cpu,cli]"   (matting is per frame; edges may shimmer)
rvm:    Robust Video Matting is a Python repo, not a CLI. Set RVM_COMMAND to a
        command that takes "<in> <out.mov-or-webm-with-alpha>" and run again.
Needs ffmpeg: brew install ffmpeg | apt install ffmpeg | winget install ffmpeg
USAGE
}

die() { echo "$*" >&2; exit 1; }

in="" stem="" key="" matte="" model="" keep=0
while [[ $# -gt 0 ]]; do
  case $1 in
    -h|--help) usage; exit 0 ;;
    --key) key=${2:?--key needs a value}; shift 2 ;;
    --matte) matte=${2:?--matte needs a value}; shift 2 ;;
    --model) model=${2:?--model needs a value}; shift 2 ;;
    --keep-alpha) keep=1; shift ;;
    -*) usage >&2; die "Unknown option: $1" ;;
    *) if [[ -z $in ]]; then in=$1; elif [[ -z $stem ]]; then stem=$1; else die "Unexpected argument: $1"; fi; shift ;;
  esac
done
[[ -n $in && -n $stem ]] || { usage >&2; exit 2; }

for tool in ffmpeg ffprobe; do
  command -v "$tool" >/dev/null ||
    die "$tool is required: brew install ffmpeg | apt install ffmpeg | winget install ffmpeg"
done
[[ -z $key || -z $matte ]] || die "Use only one of --key and --matte"
[[ $keep -eq 0 || ( -z $key && -z $matte ) ]] || die "--keep-alpha takes no --key or --matte"
if [[ -z $key && $keep -eq 0 ]]; then matte=${matte:-rembg}; fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# Frame rate of the source, kept through matting.
fps=$(ffprobe -v error -select_streams v:0 -show_entries stream=r_frame_rate \
  -of default=nw=1:nk=1 "$in")
has_audio=$(ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$in" | head -n1)

# Builds the intermediate: lossless PNG frames with alpha in $tmp/alpha.
mkdir "$tmp/alpha"
if [[ $keep -eq 1 ]]; then
  # ffmpeg's native vp9 decoder drops alpha, so decode WebM with libvpx-vp9.
  decoder=()
  if [[ $in == *.webm ]]; then decoder=(-c:v libvpx-vp9); fi
  pix=$(ffprobe -v error -select_streams v:0 -show_entries stream=pix_fmt -of default=nw=1:nk=1 "$in")
  tag=$(ffprobe -v error -select_streams v:0 -show_entries stream_tags=alpha_mode -of default=nw=1:nk=1 "$in")
  [[ $pix == *a* || $tag == 1 ]] ||
    die "$in has no alpha channel; use --key green|blue|<hex> or --matte rembg instead"
  ffmpeg -y -v error ${decoder[@]+"${decoder[@]}"} -i "$in" -pix_fmt rgba "$tmp/alpha/%05d.png"
elif [[ -n $key ]]; then
  case $key in
    green) color=0x00FF00; despill=green ;;
    blue) color=0x0000FF; despill=blue ;;
    *) color=0x${key#\#}; despill="" ;;
  esac
  filter="chromakey=${color}:0.15:0.08"
  [[ -z $despill ]] || filter+=",despill=type=${despill}"
  ffmpeg -y -v error -i "$in" -vf "$filter,format=rgba" "$tmp/alpha/%05d.png"
elif [[ $matte == rvm ]]; then
  [[ -n ${RVM_COMMAND:-} ]] || die "RVM is a Python repo (https://github.com/PeterL1n/RobustVideoMatting), not a CLI.
Run it on your clip to get an RGBA video, or set RVM_COMMAND to a command taking '<in> <out>' that writes one."
  # shellcheck disable=SC2086
  $RVM_COMMAND "$in" "$tmp/rvm.mov"
  ffmpeg -y -v error -i "$tmp/rvm.mov" -pix_fmt rgba "$tmp/alpha/%05d.png"
elif [[ $matte == rembg ]]; then
  command -v rembg >/dev/null || die 'rembg is required: pip install "rembg[cpu,cli]"'
  mkdir "$tmp/frames"
  ffmpeg -y -v error -i "$in" "$tmp/frames/%05d.png"
  rembg_args=(p)
  [[ -z $model ]] || rembg_args+=(-m "$model")
  rembg "${rembg_args[@]}" "$tmp/frames" "$tmp/alpha"
else
  die "Unknown --matte: $matte (use rembg or rvm)"
fi

# Optional audio from the source, mixed in at encode time.
audio=()
audio_args=()
if [[ -n $has_audio && -f $in ]]; then
  audio=(-i "$in")
  audio_args=(-map 0:v -map 1:a -c:a libopus -shortest)
fi
frames=(-framerate "$fps" -i "$tmp/alpha/%05d.png")

ffmpeg -y -v error "${frames[@]}" ${audio[@]+"${audio[@]}"} ${audio_args[@]+"${audio_args[@]}"} \
  -c:v libvpx-vp9 -pix_fmt yuva420p -auto-alt-ref 0 -crf 35 -b:v 0 "$stem.webm"

if [[ $(uname) == Darwin ]]; then
  ffmpeg -y -v error "${frames[@]}" -c:v hevc_videotoolbox -alpha_quality 0.75 \
    -tag:v hvc1 -allow_sw 1 "$stem.mov"
else
  echo "Skipping $stem.mov: HEVC with alpha needs macOS (hevc_videotoolbox)." >&2
fi

# Poster: not every ffmpeg build has the webp encoder, so fall back to cwebp.
if grep -q libwebp <<<"$(ffmpeg -hide_banner -encoders 2>/dev/null)"; then
  ffmpeg -y -v error -i "$tmp/alpha/00001.png" -frames:v 1 "$stem.webp"
elif command -v cwebp >/dev/null; then
  cwebp -quiet "$tmp/alpha/00001.png" -o "$stem.webp"
else
  die "No webp encoder: install cwebp (brew install webp | apt install webp) or an ffmpeg with libwebp"
fi
echo "Wrote $stem.webm and $stem.webp (plus $stem.mov on macOS)"
