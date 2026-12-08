/// <reference lib="webworker" />
import { prepareZXingModule, readBarcodes, type ReaderOptions } from "zxing-wasm/reader";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import type { Point } from "../VisionTypes";
import type { QrCorners, QrScanRequest, QrScanResponse } from "./QrWorkerProtocol";

/** Reads QR codes off the main thread, from frames the page sends; the reader is served with the game, not a CDN. */
prepareZXingModule({
  overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasmUrl : prefix + path) },
});

/** QR codes and their smaller kinds, which read from further away; up to 8 in a frame. */
const OPTIONS: ReaderOptions = { formats: ["QRCode", "MicroQRCode", "RMQRCode"], maxNumberOfSymbols: 8 };

/** Reused between frames, as the camera's size rarely changes. */
let canvas: OffscreenCanvas | undefined;

/** The frame's pixels, which the reader needs. */
const pixelsOf = (bitmap: ImageBitmap): ImageData => {
  if (canvas?.width !== bitmap.width || canvas.height !== bitmap.height) {
    canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  }
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("the QR worker needs a 2D canvas");
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, bitmap.width, bitmap.height);
};

/** A plain copy of the reader's point, which can be posted. */
const point = ({ x, y }: Point): Point => ({ x, y });

/** Reads one frame's codes, with their corners in the code's own orientation. */
const scan = async ({ bitmap }: QrScanRequest): Promise<QrScanResponse> => {
  try {
    const start = performance.now();
    const results = await readBarcodes(pixelsOf(bitmap), OPTIONS);
    const codes = results.map(({ text, position: { topLeft, topRight, bottomRight, bottomLeft } }) => ({
      text,
      corners: [point(topLeft), point(topRight), point(bottomRight), point(bottomLeft)] satisfies QrCorners,
    }));
    return { type: "codes", codes, width: bitmap.width, height: bitmap.height, ms: performance.now() - start };
  } finally {
    bitmap.close();
  }
};

self.onmessage = ({ data }: MessageEvent<QrScanRequest>) => {
  scan(data)
    .catch((error: unknown): QrScanResponse => ({ type: "error", message: String(error) }))
    .then((response) => self.postMessage(response));
};
