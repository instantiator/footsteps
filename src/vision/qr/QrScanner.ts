import type { QrReaderSetting, QrScan, QrScanRequest, QrScanResponse } from "./QrWorkerProtocol";

/**
 * Reads QR codes in camera frames, in a web worker of its own so reading never holds up body tracking.
 * One frame is read at a time, at most `scansPerSecond` a second: a frame offered sooner, or while one is being read,
 * is skipped.
 */
export class QrScanner {
  private readonly scansPerSecond: number;
  private readonly reader: QrReaderSetting;
  private readonly worker: Worker;
  /** The scan awaiting the worker's answer. */
  private pending: { resolve: (response: QrScanResponse) => void; reject: (error: Error) => void } | null = null;
  /** Whether a frame is being captured or read. */
  private busy = false;
  /** When the last scan started, in milliseconds. */
  private lastStart = -Infinity;

  /**
   * @param scansPerSecond the most frames read in a second
   * @param reader zxing-wasm, or the browser's own reader where it has one
   */
  constructor(scansPerSecond: number, reader: QrReaderSetting = "zxing") {
    this.scansPerSecond = scansPerSecond;
    this.reader = reader;
    this.worker = new Worker(new URL("./qr.worker.ts", import.meta.url), { type: "module" });
    this.worker.onmessage = ({ data }: MessageEvent<QrScanResponse>) => this.settle((pending) => pending.resolve(data));
    this.worker.onerror = (event) =>
      this.settle((pending) => pending.reject(new Error(`The QR worker failed: ${event.message}`)));
  }

  /**
   * Reads the codes in the video's current frame, unless it is too soon or a scan is running.
   * @param now the time, in milliseconds, to pace scans by
   * @returns what was read, or undefined when the frame was skipped
   */
  async scan(video: HTMLVideoElement, now: number): Promise<QrScan | undefined> {
    if (this.busy || now - this.lastStart < 1000 / this.scansPerSecond) return undefined;
    [this.busy, this.lastStart] = [true, now];
    try {
      const bitmap = await createImageBitmap(video);
      const response = await new Promise<QrScanResponse>((resolve, reject) => {
        this.pending = { resolve, reject };
        this.worker.postMessage({ bitmap, reader: this.reader } satisfies QrScanRequest, [bitmap]);
      });
      if (response.type === "error") throw new Error(response.message);
      const { codes, width, height, ms, reader } = response;
      return { codes, width, height, ms, reader };
    } finally {
      this.busy = false;
    }
  }

  /** Stops the worker; a scan in progress fails. */
  dispose(): void {
    this.worker.terminate();
    this.settle((pending) => pending.reject(new Error("The QR scanner was disposed")));
  }

  /** Answers the pending scan, if any. */
  private settle(answer: (pending: NonNullable<QrScanner["pending"]>) => void): void {
    const pending = this.pending;
    this.pending = null;
    if (pending) answer(pending);
  }
}
