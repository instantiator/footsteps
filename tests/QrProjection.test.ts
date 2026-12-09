import { describe, expect, it } from "vitest";
import { assignCodes } from "../src/components/core/layout/QrProjection";
import type { SceneQr } from "../src/components/core/layout/QrScanning";
import { cornersOf } from "../src/vision/qr/QrGeometry";
import type { QrCorners } from "../src/vision/qr/QrWorkerProtocol";

/** A code with its own top left at (x, 0). */
const code = (id: number, text: string, x = 0): SceneQr => ({
  id,
  text,
  corners: [
    { x, y: 0 },
    { x: x + 1, y: 0 },
    { x: x + 1, y: 1 },
    { x, y: 1 },
  ],
});

const CODES = [code(1, "door"), code(2, "lamp"), code(3, "key")];
const ids = (assigned: (SceneQr | undefined)[]) => assigned.map((each) => each?.id);

describe("assignCodes", () => {
  it("puts a match on the first code whose text matches, by text or pattern", () => {
    expect(ids(assignCodes([{ qrPositionMatch: "lamp" }, { qrPositionMatch: "/^k/" }], CODES, []))).toEqual([2, 3]);
  });

  it("puts an index on the code at that place, counting back from the last if negative", () => {
    const wants = [{ qrPositionIndex: "0" }, { qrPositionIndex: "-1" }, { qrPositionIndex: "5" }];
    expect(ids(assignCodes(wants, CODES, []))).toEqual([1, 3, undefined]);
  });

  it("gives each 'any' element its own code, keeping the one it had while it is there", () => {
    const anys = [{ qrPosition: "any" }, { qrPosition: "any" }];
    expect(ids(assignCodes(anys, CODES, []))).toEqual([1, 2]);
    expect(ids(assignCodes(anys, CODES, [undefined, 3]))).toEqual([1, 3]);
    expect(ids(assignCodes(anys, [code(2, "lamp")], [1, 2]))).toEqual([undefined, 2]);
  });

  it("puts nothing on a code with no codes to put it on", () => {
    expect(ids(assignCodes([{ qrPosition: "any" }, { qrPositionIndex: "0" }], [], []))).toEqual([undefined, undefined]);
  });
});

describe("cornersOf", () => {
  /** A unit square seen upside down: its own top left is at the screen's bottom right. */
  const UPSIDE_DOWN: QrCorners = [
    { x: 1, y: 1 },
    { x: 0, y: 1 },
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  ];

  it("keeps the code's own corners", () => {
    expect(cornersOf(UPSIDE_DOWN, false)).toBe(UPSIDE_DOWN);
  });

  it("orders them by screen position to fix the orientation", () => {
    expect(cornersOf(UPSIDE_DOWN, true)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ]);
  });
});
