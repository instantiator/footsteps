import { describe, expect, it } from "vitest";
import {
  cropPlacement,
  DEFAULT_CORNERS,
  floorCrop,
  floorToViewport,
  rowLength,
  type FloorView,
} from "../src/components/camera/FloorGeometry";
import { DEFAULT_FLOOR_SIZE } from "../src/components/camera/FloorSize";
import { beyondViewportX, screenEdgeValue, uprightQuad, type UprightItem } from "../src/components/camera/UprightQuad";
import type { Point } from "../src/vision/VisionTypes";

/** The default floor, square on to the camera. */
const VIEW: FloorView = {
  corners: DEFAULT_CORNERS,
  crop: cropPlacement(floorCrop(DEFAULT_CORNERS), false),
  mirrored: false,
};
const VIEWPORT = { width: 1240, height: 1000 };

/** A door-shaped item, 100 × 200 px, standing on its bottom centre in the middle of the floor. */
const DOOR: UprightItem = {
  box: { width: 100, height: 200 },
  anchor: { x: 50, y: 200 },
  floor: { x: 50, y: 40 },
  height: 0,
  rotate: 0,
  scale: 1,
};

const quadOf = (item: Partial<UprightItem> = {}) =>
  uprightQuad(VIEW, VIEWPORT, { ...DOOR, ...item }, DEFAULT_FLOOR_SIZE);
const expectNear = (actual: Point, expected: Point) => {
  expect(actual.x).toBeCloseTo(expected.x, 1);
  expect(actual.y).toBeCloseTo(expected.y, 1);
};

describe("uprightQuad", () => {
  it("unturned on a square-on floor, matches the flat placement: scaled for its depth about its anchor, on its spot", () => {
    const height = 10;
    const quad = quadOf({ height });
    // The flat placement: scaled by the row's width against the front's, the anchor on its spot, raised by its height
    const scale = rowLength(VIEW, VIEWPORT, 40) / rowLength(VIEW, VIEWPORT, 100);
    const spot = floorToViewport(VIEW, DOOR.floor);
    const rise = (height / 100) * rowLength(VIEW, VIEWPORT, 40);
    const flat = ({ x, y }: Point) => ({
      x: spot.x * VIEWPORT.width + scale * (x - DOOR.anchor.x),
      y: spot.y * VIEWPORT.height - rise + scale * (y - DOOR.anchor.y),
    });
    expectNear(quad.backLeft, flat({ x: 0, y: 0 }));
    expectNear(quad.backRight, flat({ x: 100, y: 0 }));
    expectNear(quad.frontRight, flat({ x: 100, y: 200 }));
    expectNear(quad.frontLeft, flat({ x: 0, y: 200 }));
  });

  it.each([0, 30, 90, -45])("keeps its anchor on its floor spot, turned %s°", (rotate) => {
    // Anchored at its bottom left corner, so that corner stands on the spot
    const quad = quadOf({ rotate, anchor: { x: 0, y: 200 } });
    const spot = floorToViewport(VIEW, DOOR.floor);
    expectNear(quad.frontLeft, { x: spot.x * VIEWPORT.width, y: spot.y * VIEWPORT.height });
  });

  it("turned 90°, runs back to front facing the left edge: its sides line up on the middle of a square-on floor", () => {
    const quad = quadOf({ rotate: 90 });
    expect(quad.frontLeft.x).toBeCloseTo(quad.frontRight.x, 0);
    // Its right edge comes towards the front, so lower on screen
    expect(quad.frontRight.y).toBeGreaterThan(quad.frontLeft.y);
  });

  it("draws a larger scale larger, about its anchor", () => {
    const [normal, half] = [quadOf(), quadOf({ scale: 0.5 })];
    expect(half.frontRight.x - half.frontLeft.x).toBeCloseTo((normal.frontRight.x - normal.frontLeft.x) / 2, 1);
    expect(half.frontLeft.y - half.backLeft.y).toBeCloseTo((normal.frontLeft.y - normal.backLeft.y) / 2, 1);
    expectNear(half.frontLeft, {
      x: (normal.frontLeft.x + normal.frontRight.x) / 2 - (normal.frontRight.x - normal.frontLeft.x) / 4,
      y: normal.frontLeft.y,
    });
  });
});

describe("beyondViewportX", () => {
  /** The door's quad, stood at x on its row: just past the screen's edge, by the keyword's x. */
  const quadAt = (y: number, side: "beyond-viewport-left" | "beyond-viewport-right") => {
    const x = beyondViewportX(VIEW, VIEWPORT, { ...DOOR, y }, side);
    return quadOf({ floor: { x, y } });
  };

  it.each([20, 90, 150])("stands an item just past the left edge, at depth %d", (y) => {
    const quad = quadAt(y, "beyond-viewport-left");
    expect(quad.frontRight.x).toBeCloseTo(0, 0);
    expect(quad.frontLeft.x).toBeLessThan(0);
  });

  it.each([20, 90, 150])("stands an item just past the right edge, at depth %d", (y) => {
    const quad = quadAt(y, "beyond-viewport-right");
    expect(quad.frontLeft.x).toBeCloseTo(VIEWPORT.width, 0);
    expect(quad.frontRight.x).toBeGreaterThan(VIEWPORT.width);
  });

  it("stands further out, in floor units, nearer the back, where the floor is narrower on screen", () => {
    const back = beyondViewportX(VIEW, VIEWPORT, { ...DOOR, y: 0 }, "beyond-viewport-left");
    const front = beyondViewportX(VIEW, VIEWPORT, { ...DOOR, y: 100 }, "beyond-viewport-left");
    expect(back).toBeLessThan(front);
  });
});

describe("screenEdgeValue", () => {
  /** A player-sized door, drawn at 1.5 times its box. */
  const sized = { ...DOOR, scale: 1.5 };
  const edge = (y: number, at: Parameters<typeof screenEdgeValue>[3]) =>
    screenEdgeValue(VIEW, VIEWPORT, { ...sized, y }, at);
  const quadWith = (y: number, item: Partial<UprightItem>) =>
    quadOf({ ...sized, floor: { x: 50, y }, ...item, height: (item.height ?? 0) * sized.scale });

  it.each([20, 90, 150])("puts an item's sides on the screen's sides, at depth %d", (y) => {
    expect(quadWith(y, { floor: { x: edge(y, "at-left-edge"), y } }).frontLeft.x).toBeCloseTo(0, 0);
    expect(quadWith(y, { floor: { x: edge(y, "at-right-edge"), y } }).frontRight.x).toBeCloseTo(VIEWPORT.width, 0);
  });

  it.each([20, 90, 150])("raises an item's top to the screen's top, and its bottom to the bottom, at depth %d", (y) => {
    expect(quadWith(y, { height: edge(y, "at-top-edge") }).backLeft.y).toBeCloseTo(0, 0);
    expect(quadWith(y, { height: edge(y, "at-bottom-edge") }).frontLeft.y).toBeCloseTo(VIEWPORT.height, 0);
  });
});
