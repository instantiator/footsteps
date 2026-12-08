# Model benchmarks

How fast each vision model runs, and how many people, hands and feet it finds, measured with the vision bench. Each
run is recorded here, newest first. The decisions the numbers led to are in [ADR 0004 (vision
optimisations)](ADRs/0004-vision-optimisations.md) and [ADR 0005 (vision models)](ADRs/0005-vision-models.md), which
hold the full tables for their runs.

## Running the bench

```sh
VISION_BENCH=1 scripts/run-browser-tests.sh vision-bench -g "empty room"
```

The bench shows a fake camera an empty room and then 25 photos of people (`tests/browser/fixtures/people/`: indoor
rooms, groups of 2–10, children, people from behind, backlighting and motion blur). It prints one `vision-bench`
JSON line per scene with its median fps, inference ms, and the people, hands and feet found against those expected.
Feet are expected only in full-length photos. The other test, "while the balloons challenge plays", measures the
game as played.

| Variable              | Effect                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------ |
| `VISION_BENCH_QUERY`  | Adds config, eg. `&visionModel=mediapipe`, `&visionModel=movenet`, `&visionInputWidth=800` |
| `VISION_BENCH_CAMERA` | The fake camera's size; by default `1280x720`, what the game asks a real camera for        |
| `VISION_BENCH_PLAIN`  | Measures plain silhouettes, as played, rather than the debug view                          |
| `VISION_BENCH_SHOTS`  | Saves each scene's view to that folder, named by `VISION_BENCH_LABEL`                      |

The totals below count found people, hands and feet up to the number expected in each photo (people in the
background aren't counted twice). "Exact" is the photos where the number of people found was right. Median fps and
ms are over the 25 photos.

The headless bench runs on a 30 fps fake camera, so no row can go above 30 fps. It doesn't show real-room effects
such as people at the back of the room, lighting, or a camera behind the players. Those come from camera sessions
(`docs/testing/sessions/`).

## 2026-12-08: native BarcodeDetector against zxing-wasm (004.02.03)

`QR_BENCH=1 scripts/run-browser-tests.sh qr-bench` times the game's own QR worker, with each reader, on 1280×720
frames holding 1, 4 or 8 codes, 220 pixels wide and upright: the median of 30 reads. This was run in Playwright's
Chromium on an Apple M1. These times include drawing the frame to read it, which the table below this one doesn't
count.

| Reader                     | Format |   Codes | Read    | Median ms        |
| -------------------------- | ------ | ------: | ------- | ---------------- |
| native (`BarcodeDetector`) | QR     | 1, 4, 8 | all     | 14.1, 16.9, 20.0 |
| zxing-wasm                 | QR     | 1, 4, 8 | all     | 7.9, 8.8, 7.8    |
| native (`BarcodeDetector`) | Aztec  | 1, 4, 8 | 1, 2, 3 | 13.3, 17.6, 23.9 |
| zxing-wasm                 | Aztec  | 1, 4, 8 | all     | 7.9, 8.3, 7.5    |

The browser's reader is about twice as slow as zxing-wasm here, and misses Aztec codes when several are in view. So
`qrReader` defaults to `zxing`, and `native` is there to try on other machines, such as Chrome on Android.

## 2026-12-08: QR code reading (ADR 0013)

[ADR 0013](ADRs/0013-qr-code-detection.md) reads QR codes with zxing-wasm 3.1.8, in a worker of its own. These are
the median times to read one frame in Chromium on an Apple M1. Each frame was drawn with 0–8 codes, turned and
sheared, either 160 or 60 pixels wide, and read with the reader's settings: QR, Micro QR and rMQR, up to 8 codes.

| Frame    | Codes | Code size | `tryHarder` on (used)   | `tryHarder` off         |
| -------- | ----: | --------: | ----------------------- | ----------------------- |
| 1280×720 |     0 |         — | 3.5–4.3 ms              | 3.3 ms                  |
| 1280×720 |     1 |  160 / 60 | 3.8 / 3.5 ms, both read | 3.6 / 3.3 ms, both read |
| 1280×720 |     4 |  160 / 60 | 4.4 / 3.9 ms, all read  | 4.3 / 3.6 ms, 3 of 4    |
| 1280×720 |     8 |  160 / 60 | 3.9 / 3.8 ms, all read  | 3.8 / 4.0 ms, 5 of 8    |
| 960×540  |     8 |  160 / 60 | 2.6 / 2.5 ms, all read  | 2.6 / 2.7 ms, 6 of 8    |

Reading takes about 4 ms a frame at the camera's full 720p, so the reader stays at full resolution, which small codes
need. `tryHarder` (the reader's default) stays on: it costs almost nothing and finds small codes the faster mode
misses. Scanning is still capped at `qrScansPerSecond` (15), which leaves the CPU to the rest of the game.

## 2026-11-30: after the 004.01.01 dependency upgrade

Headless Chromium, Apple M1, WebGPU in the worker, 720p fake camera, each model's defaults. MediaPipe tasks-vision
1.2.3 (up from 1.1.0); TensorFlow.js unchanged at 4.22.

| Model                              | People found | Exact |  Hands | Feet (full length) | Median fps | Median ms | Empty room ms |
| ---------------------------------- | -----------: | ----: | -----: | -----------------: | ---------: | --------: | ------------: |
| `bodypix` (default)                |        53/63 | 15/25 | 67/126 |             72/108 |       12.4 |        80 |            37 |
| `mediapipe` (Pose Landmarker full) |        29/63 | 12/25 | 47/126 |             45/108 |       29.5 |        33 |            15 |
| `movenet` (with selfie masks)      |        41/63 | 16/25 | 56/126 |             55/108 |       30.0 |        22 |            20 |

- MediaPipe 1.2.3 loads and tracks as 1.1.0 did, with totals close to ADR 0005's run.
- BodyPix finds fewer hands than ADR 0004's 720p run of the same settings (67 against 80 of 126; feet 72 against 75).
  TensorFlow.js and BodyPix didn't change in this upgrade. The likely cause is 003.03.07, which drops a hand whose
  pixels touch the picture's edge (camera session 2, G3), as several photos crop people at their hands. This hasn't
  been confirmed by benching the commit before it.
- BodyPix is still the only model that finds most people in groups. MoveNet is the fastest, and the closest on people
  counts.

## 2026-10: models compared (ADR 0005)

640×480 fake camera, the same 25 photos, up to ten people. Full per-photo table in [ADR 0005](ADRs/0005-vision-models.md#measurements).

| Setup                 | People found | Exact |  Hands |   Feet | Median fps | Median ms |
| --------------------- | -----------: | ----: | -----: | -----: | ---------: | --------: |
| bodypix-mobilenet-s16 |        48/63 | 15/25 | 66/126 | 60/108 |       10.1 |        72 |
| bodypix-resnet50-s32  |        50/63 | 16/25 | 39/126 | 52/108 |        7.4 |       111 |
| mediapipe-full        |        31/63 | 13/25 | 51/126 | 45/108 |       18.9 |        28 |
| movenet-selfie        |        45/63 | 17/25 | 56/126 | 60/108 |       28.5 |        20 |

BodyPix MobileNetV1 was chosen for finding the most people and feet.

## 2026-10: tuning BodyPix for 720p, and the loop (ADR 0004)

From [ADR 0004](ADRs/0004-vision-optimisations.md#measurements):

- WebGPU in a worker took MobileNetV1 from 16.6 to 22.9 fps on an empty 640×480 room, and ResNet50 from 6.1 to 10.0.
- At 720p, frames 960 wide and 3 refinement steps (the default) gave 10.0 fps and 80/126 hands, 75/108 feet. A
  640-wide input was faster (14.9 fps) but lost about a third of the hands and feet.
- With the default, an empty room ran at 15 fps, one or two people at 10–13 fps, and groups of four to ten at
  4.6–7.3 fps.
- Working on the next frame while one is drawn took one person in the balloons challenge from 15.1 to 20.6 fps.

## Adding a run

Run the bench for each model you're comparing, add a dated section above the previous ones with the totals, and
say what changed since the last run. A run that leads to a decision belongs in an ADR too.
