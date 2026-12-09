import { describe, expect, it } from "vitest";
import { centreOf, screenCorners, toCsv } from "../src/vision/qr/QrGeometry";
import type { QrCorners } from "../src/vision/qr/QrWorkerProtocol";
import { scenePointForImage } from "../src/components/core/layout/QrScanning";

/** A unit square's corners in the code's own order, turned a number of quarter turns clockwise on screen. */
const turned = (quarterTurns: number): QrCorners => {
  const square: QrCorners = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 0, y: 1 },
  ];
  const [a, b, c, d] = square.map((_, i) => square[(i + 4 - quarterTurns) % 4]);
  return [a, b, c, d];
};

/** The unit square by screen position. */
const UPRIGHT = {
  topLeft: { x: 0, y: 0 },
  topRight: { x: 1, y: 0 },
  bottomRight: { x: 1, y: 1 },
  bottomLeft: { x: 0, y: 1 },
};

describe("screenCorners", () => {
  it.each([0, 1, 2, 3])("finds the screen's corners of a code turned %i quarter turns", (quarterTurns) => {
    expect(screenCorners(turned(quarterTurns))).toEqual(UPRIGHT);
  });

  it("finds them for a mirrored code, whose corners run anticlockwise", () => {
    const [a, b, c, d] = turned(1);
    expect(screenCorners([a, d, c, b])).toEqual(UPRIGHT);
  });

  it("starts at the corner whose top edge runs most nearly left to right when tilted", () => {
    const tilted: QrCorners = [
      { x: 0, y: 0.2 },
      { x: 1, y: 0 },
      { x: 1.2, y: 1 },
      { x: 0.2, y: 1.2 },
    ];
    expect(screenCorners(tilted).topLeft).toEqual({ x: 0, y: 0.2 });
  });
});

describe("centreOf", () => {
  it("averages the corners", () => {
    expect(centreOf(turned(0))).toEqual({ x: 0.5, y: 0.5 });
  });
});

describe("toCsv", () => {
  it("joins plain texts with commas", () => {
    expect(toCsv(["a", "b c"])).toBe("a,b c");
  });

  it("quotes texts with commas or quotes, doubling the quotes", () => {
    expect(toCsv(["a,b", 'say "hi"', "c"])).toBe('"a,b","say ""hi""",c');
  });

  it("is empty for no texts", () => {
    expect(toCsv([])).toBe("");
  });
});

describe("scenePointForImage", () => {
  it("gives a 2D scene's point as a % of the picture, which fills it", () => {
    expect(scenePointForImage({ x: 0.25, y: 0.5 }, { floor: undefined, mirrored: false })).toEqual({ x: 25, y: 50 });
  });

  it("flips a mirrored picture's point", () => {
    expect(scenePointForImage({ x: 0.25, y: 0.5 }, { floor: undefined, mirrored: true })).toEqual({ x: 75, y: 50 });
  });
});
