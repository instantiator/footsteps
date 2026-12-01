#!/usr/bin/env bash
# Downloads the default vision model (BodyPix MobileNetV1 0.75, stride 16, 2-byte weights) into public/models, so
# camera mode works without reaching Google's storage. The files are committed; rerun this only to refresh them.
# The weights come from tensorflow/tfjs-models, licensed Apache-2.0.
set -euo pipefail

BASE=https://storage.googleapis.com/tfjs-models/savedmodel/bodypix/mobilenet/quant2/075
OUT="$(dirname "$0")/../public/models/bodypix/mobilenet/quant2/075"

mkdir -p "$OUT"
curl -sSf -o "$OUT/model-stride16.json" "$BASE/model-stride16.json"
node -e 'for (const w of require(process.argv[1]).weightsManifest) for (const p of w.paths) console.log(p)' \
  "$(cd "$OUT" && pwd)/model-stride16.json" |
  while read -r shard; do curl -sSf -o "$OUT/$shard" "$BASE/$shard"; done
echo "Saved to $OUT:"
ls -l "$OUT"
