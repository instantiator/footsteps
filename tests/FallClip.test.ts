import { describe, expect, it } from "vitest";
import { DEFAULT_CORNERS, imageForScreenFloor } from "../src/components/camera/FloorGeometry";
import {
  fallClipLine,
  fallKeyframes,
  fallLine,
  floorTilesIn,
  type FloorTile,
} from "../src/components/core/effects/FallClip";

/** A tile from its left, back, right and front edges. */
const tile = ([left, back, right, front]: number[], loadBearing: boolean): FloorTile => ({
  area: { left, back, right, front },
  loadBearing,
});

/** The pits stage: a load-bearing floor with a pit across it, from y 31 to 49. */
const PITS = [tile([0, 0, 100, 100], true), tile([30, 31, 100, 49], false)];

describe("fallClipLine", () => {
  it("is the player's own line on a load-bearing area: they sink into the floor", () => {
    expect(fallClipLine({ x: 10, y: 40 }, PITS)).toBe(40);
  });

  it("is the pit's front edge for a player in it: they fall behind the floor in front", () => {
    // Within the search's half-unit step of the edge
    expect(fallClipLine({ x: 50, y: 40 }, PITS)).toBeGreaterThan(49);
    expect(fallClipLine({ x: 50, y: 40 }, PITS)).toBeLessThanOrEqual(49.5);
  });

  it("is none with nothing load-bearing in front", () => {
    expect(fallClipLine({ x: 50, y: 40 }, [tile([30, 31, 100, 100], false)])).toBeUndefined();
    expect(fallClipLine({ x: 50, y: 40 }, [])).toBeUndefined();
  });

  it("goes by the topmost area, the last in document order", () => {
    const covered = [tile([30, 31, 100, 49], false), tile([0, 0, 100, 100], true)];
    expect(fallClipLine({ x: 50, y: 40 }, covered)).toBe(40);
  });
});

describe("floorTilesIn", () => {
  it("reads the floor areas in order, and which are load-bearing", () => {
    document.body.innerHTML = `
      <div data-floor-area="0 0 100 100" data-floor-load-bearing></div>
      <div data-floor-area="30 31 100 49"></div>
      <div data-floor-area="nonsense"></div>`;
    expect(floorTilesIn(document)).toEqual([tile([0, 0, 100, 100], true), tile([30, 31, 100, 49], false)]);
  });
});

describe("fallLine", () => {
  const where = { ground: { x: 50, y: 50 }, position: { x: 50, y: 40 } };

  it("runs along the floor at the clip's y, from the floor's left edge to its right", () => {
    const line = fallLine({ where, floor: { corners: DEFAULT_CORNERS, mirrored: false } }, PITS)!;
    const y = fallClipLine(where.position, PITS)!;
    expect(line[0]).toEqual(imageForScreenFloor(DEFAULT_CORNERS, { x: 0, y }, false));
    expect(line[1]).toEqual(imageForScreenFloor(DEFAULT_CORNERS, { x: 100, y }, false));
  });

  it("is level across the image without a floor, and none with nothing to fall behind", () => {
    expect(fallLine({ where, floor: { mirrored: false } }, [tile([0, 0, 100, 100], true)])).toEqual([
      { x: 0, y: 0.4 },
      { x: 1, y: 0.4 },
    ]);
    expect(fallLine({ where, floor: { mirrored: false } }, [])).toBeUndefined();
  });
});

describe("fallKeyframes", () => {
  const motion = { origin: { x: 0.5, y: 0.8 }, distance: 1, scale: 0.8 };

  it("moves down and shrinks about the feet, without a clip when there's no line", () => {
    const frames = fallKeyframes(motion);
    expect(frames[0]).toEqual({ offset: 0, translate: "0 0.00%", scale: "1" });
    expect(frames.at(-1)).toEqual({ offset: 1, translate: "0 100.00%", scale: "0.8" });
    expect(frames.every((frame) => frame.clipPath === undefined)).toBe(true);
  });

  /** The y of the clip's lower edge in the wrapper, at a keyframe, from its polygon's last two points. */
  const clipBottom = (frame: Keyframe) => {
    const points = String(frame.clipPath)
      .match(/-?[\d.]+%/g)!
      .map(parseFloat);
    return (points[5] + points[7]) / 2 / 100;
  };

  it("keeps the clip on the line on screen while the player moves and shrinks", () => {
    const line: [{ x: number; y: number }, { x: number; y: number }] = [
      { x: 0, y: 0.8 },
      { x: 1, y: 0.8 },
    ];
    for (const frame of fallKeyframes(motion, line)) {
      const [down, size] = [parseFloat(String(frame.translate).split(" ")[1]) / 100, Number(frame.scale)];
      // Where the clip's edge, at the wrapper's middle, lands on screen once moved and shrunk about the feet
      const onScreen = motion.origin.y + size * (clipBottom(frame) - motion.origin.y) + down;
      expect(onScreen).toBeCloseTo(0.8, 2);
    }
  });
});
