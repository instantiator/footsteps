import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QrScanner } from "../src/vision/qr/QrScanner";
import type { QrScanRequest, QrScanResponse } from "../src/vision/qr/QrWorkerProtocol";

/** A stand-in worker that records what it is sent, and answers when the test says. */
class FakeWorker {
  static latest: FakeWorker;
  readonly sent: { request: QrScanRequest; transfer: Transferable[] }[] = [];
  onmessage: ((event: MessageEvent<QrScanResponse>) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  terminated = false;

  constructor() {
    FakeWorker.latest = this;
  }

  postMessage(request: QrScanRequest, transfer: Transferable[] = []) {
    this.sent.push({ request, transfer });
  }

  terminate() {
    this.terminated = true;
  }

  /** Delivers a response to the scanner. */
  answer(response: QrScanResponse) {
    this.onmessage?.(new MessageEvent("message", { data: response }));
  }
}

const bitmap = { close: vi.fn() };
const video = document.createElement("video");
const CODES = {
  type: "codes" as const,
  codes: [
    {
      text: "door",
      corners: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 0, y: 1 },
      ],
    },
  ],
  width: 640,
  height: 480,
  ms: 7,
  reader: "zxing" as const,
} satisfies QrScanResponse;

/** Lets the scanner capture its frame and post it. */
const settle = () => new Promise((resolve) => setTimeout(resolve));

beforeEach(() => {
  vi.stubGlobal("Worker", FakeWorker);
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => bitmap),
  );
});

afterEach(() => vi.unstubAllGlobals());

describe("QrScanner", () => {
  it("sends the frame to the worker, transferred, and gives back what it read", async () => {
    const scanner = new QrScanner(10);
    const scan = scanner.scan(video, 0);
    await settle();
    expect(FakeWorker.latest.sent).toEqual([{ request: { bitmap, reader: "zxing" }, transfer: [bitmap] }]);
    FakeWorker.latest.answer(CODES);
    await expect(scan).resolves.toEqual({ codes: CODES.codes, width: 640, height: 480, ms: 7, reader: "zxing" });
  });

  it("asks the worker for the reader it was given", async () => {
    const scanner = new QrScanner(10, "native");
    void scanner.scan(video, 0);
    await settle();
    expect(FakeWorker.latest.sent[0].request).toMatchObject({ reader: "native" });
  });

  it("skips a frame while one is being read", async () => {
    const scanner = new QrScanner(1000);
    const first = scanner.scan(video, 0);
    await expect(scanner.scan(video, 50)).resolves.toBeUndefined();
    await settle();
    FakeWorker.latest.answer(CODES);
    await first;
    expect(FakeWorker.latest.sent).toHaveLength(1);
  });

  it("skips frames offered sooner than its rate allows", async () => {
    const scanner = new QrScanner(10);
    const first = scanner.scan(video, 0);
    await settle();
    FakeWorker.latest.answer(CODES);
    await first;
    await expect(scanner.scan(video, 99)).resolves.toBeUndefined();
    const next = scanner.scan(video, 100);
    await settle();
    FakeWorker.latest.answer(CODES);
    await expect(next).resolves.toBeDefined();
  });

  it("fails a scan the worker reports an error for, and scans again afterwards", async () => {
    const scanner = new QrScanner(1000);
    const failed = scanner.scan(video, 0);
    await settle();
    FakeWorker.latest.answer({ type: "error", message: "bad frame" });
    await expect(failed).rejects.toThrow("bad frame");
    const next = scanner.scan(video, 10);
    await settle();
    FakeWorker.latest.answer(CODES);
    await expect(next).resolves.toBeDefined();
  });

  it("stops the worker and fails a scan in progress when disposed", async () => {
    const scanner = new QrScanner(10);
    const scan = scanner.scan(video, 0);
    await settle();
    scanner.dispose();
    await expect(scan).rejects.toThrow("disposed");
    expect(FakeWorker.latest.terminated).toBe(true);
  });
});
