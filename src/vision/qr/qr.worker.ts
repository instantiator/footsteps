/// <reference lib="webworker" />
import { prepareZXingModule, readBarcodes, type ReaderOptions } from "zxing-wasm/reader";
import wasmUrl from "zxing-wasm/reader/zxing_reader.wasm?url";
import type { Point } from "../VisionTypes";
import type { QrCorners, QrDetection, QrReader, QrScanRequest, QrScanResponse } from "./QrWorkerProtocol";

/** The browser's own barcode reader, where it has one: only what this worker uses. */
interface NativeBarcodeDetector {
  detect(image: ImageBitmap): Promise<{ rawValue: string; cornerPoints: Point[] }[]>;
}

/** The browser's `BarcodeDetector`, which only some browsers have; `typeof` checks it is there before use. */
declare const BarcodeDetector: {
  new (options: { formats: string[] }): NativeBarcodeDetector;
  getSupportedFormats(): Promise<string[]>;
};

/** Reads QR codes off the main thread, from frames the page sends; the reader is served with the game, not a CDN. */
prepareZXingModule({
  overrides: { locateFile: (path: string, prefix: string) => (path.endsWith(".wasm") ? wasmUrl : prefix + path) },
});

/** QR codes, their smaller kinds (which read from further away), and Aztec codes; up to 8 in a frame. */
const OPTIONS: ReaderOptions = { formats: ["QRCode", "MicroQRCode", "RMQRCode", "Aztec"], maxNumberOfSymbols: 8 };

/** The formats asked of the browser's reader, which has no Micro QR or rMQR. */
const NATIVE_FORMATS = ["qr_code", "aztec"];

/** The browser's reader, made once; undefined where it can't read QR codes. */
let native: Promise<NativeBarcodeDetector | undefined> | undefined;

/** The browser's reader, if it has one that reads QR codes. */
const nativeReader = (): Promise<NativeBarcodeDetector | undefined> =>
  (native ??= (async () => {
    if (typeof BarcodeDetector === "undefined") return undefined;
    const supported = await BarcodeDetector.getSupportedFormats();
    const formats = NATIVE_FORMATS.filter((format) => supported.includes(format));
    return formats.includes("qr_code") ? new BarcodeDetector({ formats }) : undefined;
  })().catch(() => undefined));

/** Reused between frames, as the camera's size rarely changes. */
let canvas: OffscreenCanvas | undefined;

/** The frame's pixels, which zxing needs. */
const pixelsOf = (bitmap: ImageBitmap): ImageData => {
  if (canvas?.width !== bitmap.width || canvas.height !== bitmap.height) {
    canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  }
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("the QR worker needs a 2D canvas");
  context.drawImage(bitmap, 0, 0);
  return context.getImageData(0, 0, bitmap.width, bitmap.height);
};

/** A plain copy of a reader's point, which can be posted. */
const point = ({ x, y }: Point): Point => ({ x, y });

/** Reads with zxing, whose corners are in the code's own orientation. */
const readZxing = async (bitmap: ImageBitmap): Promise<QrDetection[]> =>
  (await readBarcodes(pixelsOf(bitmap), OPTIONS)).map(
    ({ text, position: { topLeft, topRight, bottomRight, bottomLeft } }) => ({
      text,
      corners: [point(topLeft), point(topRight), point(bottomRight), point(bottomLeft)] satisfies QrCorners,
    }),
  );

/** Reads with the browser's reader; its four corners are in the same order as zxing's. */
const readNative = async (reader: NativeBarcodeDetector, bitmap: ImageBitmap): Promise<QrDetection[]> =>
  (await reader.detect(bitmap))
    .filter(({ cornerPoints }) => cornerPoints.length === 4)
    .map(({ rawValue, cornerPoints: [a, b, c, d] }) => ({
      text: rawValue,
      corners: [point(a), point(b), point(c), point(d)] satisfies QrCorners,
    }));

/** Reads one frame's codes with zxing, or with the browser's reader if asked for and it has one. */
const scan = async ({ bitmap, reader }: QrScanRequest): Promise<QrScanResponse> => {
  try {
    const start = performance.now();
    const browser = reader === "native" ? await nativeReader() : undefined;
    const codes = browser ? await readNative(browser, bitmap) : await readZxing(bitmap);
    const used: QrReader = browser ? "native" : "zxing";
    const { width, height } = bitmap;
    return { type: "codes", codes, width, height, ms: performance.now() - start, reader: used };
  } finally {
    bitmap.close();
  }
};

self.onmessage = ({ data }: MessageEvent<QrScanRequest>) => {
  scan(data)
    .catch((error: unknown): QrScanResponse => ({ type: "error", message: String(error) }))
    .then((response) => self.postMessage(response));
};
