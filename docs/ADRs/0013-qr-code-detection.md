# ADR 0013: QR code detection

- Status: Accepted
- Date: 2026-12-08

## Context

Games want players to hold printed codes, or a phone, up to the camera. A code's text can answer a challenge, its
arrival or position can fire rules, and HTML can be pinned onto it so the code looks like the thing it stands for.
That needs a reader that:

- finds several codes in one camera frame;
- gives all four corners of each, in a steady order as the code turns or tilts;
- copes with small codes, or codes held far away;
- is fast enough not to slow the body tracking that already runs on every frame
  ([ADR 0005](0005-vision-models.md)).

## Options considered

### Which reader

| Option                                              | Codes per frame | Four corners                       | Speed                                                                        | Small or far codes           | Browsers                                   | Verdict                   |
| --------------------------------------------------- | --------------- | ---------------------------------- | ---------------------------------------------------------------------------- | ---------------------------- | ------------------------------------------ | ------------------------- |
| zxing-wasm (ZXing-C++ compiled to WebAssembly, MIT) | many            | yes, in the code's own orientation | fast; a cheap scan for finder patterns comes first, plus its own downscaling | good; Micro QR and rMQR help | all, in a worker                           | **chosen**                |
| The browser's own `BarcodeDetector`                 | many            | yes                                | fastest                                                                      | good                         | Chrome on macOS, Android and ChromeOS only | **fast path** (004.02.03) |
| jsQR / qr-scanner                                   | 1               | yes                                | slow (plain JavaScript)                                                      | weak                         | all                                        | rejected                  |
| @zxing/library (JavaScript port)                    | 1               | partly                             | slow                                                                         | weak                         | all                                        | rejected                  |
| quirc (WebAssembly ports)                           | many            | yes                                | fast                                                                         | fair                         | all                                        | its packages are stale    |
| OpenCV.js WeChat QR (a neural network detector)     | many            | yes                                | moderate                                                                     | best                         | all                                        | an 8–10 MB download       |

### QR codes, or tracking markers

Fiducial markers are printed patterns made for cameras to track. Square ones (AprilTag, ArUco) and round ones (CCTag,
RUNE-Tag, reacTIVision) track better than QR codes at a distance and under motion blur. But each carries only a
number, not text, players can't make one with a phone, and their browser ports are stale or missing. Round markers
give a centre and an ellipse rather than four corners.

## Decision

QR codes, read by zxing-wasm in a web worker of its own, with its `.wasm` file served by the game rather than a CDN.
It reads QR, Micro QR and rMQR codes.

What a game sees goes in `game.qr`, beside `game.players`: it lives only for the session, and isn't scene state.
Coordinates are in % of the scene box. The same shape could later carry fiducial markers, with an ID such as
`"aruco:12"` as their text.

## Consequences

- Works in every browser the game supports, at the cost of a download of about 1 MB, made only when a scene turns
  scanning on.
- Frames are scanned a set number of times a second (15 by default), not every frame. Outlines and pinned elements
  still move every animation frame, using the latest smoothed corners.
- A code that goes unseen briefly (1 s by default) keeps its last place, so a hand passing in front doesn't fire
  `disappear` rules.
- Saving and `resetState` never touch QR data, as it isn't scene state.
- A scene that scans needs the camera to read held-up codes; codes typed in with Q (004.02.03) need none.
- Telling two copies of the same code apart rests on where they are, so two copies that cross may swap identities.

## Detail

### Changes from the prompt

1. **The data goes in `game.qr`, not scene state.** Writing scene state each frame would re-render templates and
   re-run `when` rules; this is the reason `PositionPublisher` exists.
2. **Two sets of corners.** "As received" corners are `[topLeft, topRight, bottomRight, bottomLeft]` of the printed
   code, so they turn as it turns. "Screen" corners are sorted by where they are on screen. Both allow for a mirrored
   picture.
3. **`csv`** quotes text that contains a comma or a quote.
4. **Order** (`texts`, and `data-qr-position-index`) is the order codes first appeared, not the reader's order, which
   shuffles from scan to scan. Two copies of the same text are tracked as two codes.
5. **Persistence:** a code unseen for `holdMs` (default 1000) is gone. Until then it keeps its last corners.
6. **`disappear` with `forMs`** fires once the code has been gone a further `forMs`.
7. **`obscure` and `near` re-arm** when they stop being true. `still` means no corner has moved more than
   `qrStillWithin` (default 1% of the scene's width) since timing began; moving further starts the timer again.
8. **Turning scanning on and off:** the scene's `qr.enabled` is the starting value, and the `qrScanning` action
   changes it while the scene shows.
9. **Pinned elements are hidden** while they have no code. The engine marks a placed element `data-qr-visible`.

### Amendment (004.02.03): the browser's reader, and Aztec

- **The browser's reader, opt-in.** The worker can read with `BarcodeDetector` where the browser reads `qr_code` (Chrome
  on macOS, Android and ChromeOS), falling back to zxing-wasm. But measured on an M1
  ([model benchmarks](../model-benchmarks.md)), it was about twice as slow as zxing-wasm, and missed Aztec codes when
  several were in view. So `qrReader` defaults to `zxing`, and `native` is a setting to try on other machines. The
  native reader doesn't read Micro QR or rMQR either.
- **Aztec as the second marker.** `BarcodeDetector` doesn't read fiducials: its formats are QR, Aztec, Data Matrix,
  PDF417 and linear barcodes. Nor does zxing-wasm. ArUco or AprilTag would need a second detector with no native path,
  and a table from keywords to tag IDs that shifts whenever a game's codes change. Aztec codes have a bullseye finder
  that tolerates angles and needs no quiet zone. Both readers read them, they carry the same text as a QR code, and
  nothing after the reader changes. So a game's printables come in pairs: `keyword.qrcode.png` and
  `keyword.aztec.png`. True fiducials stay possible later, with `game.qr`'s shape unchanged.

### Performance

The reader runs in its own worker at the camera's full resolution, since small codes need the pixels. One scan is in
flight at a time; a frame that arrives during one is skipped. Body tracking runs on WebGPU in a different worker, so
the two don't wait on each other. The timings measured are in [model benchmarks](../model-benchmarks.md).
