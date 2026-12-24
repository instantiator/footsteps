import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cropPlacement,
  DEFAULT_CORNERS,
  floorCrop,
  floorToViewport,
  type Rect,
} from "../src/components/camera/FloorGeometry";
import {
  clearestOffset,
  coveredProportion,
  needsToMove,
  parseRemainVisible,
  rectObscurer,
  type Offset,
  type Placement,
  type RemainVisible,
} from "../src/components/core/layout/RemainVisible";
import { keepDodges, useRemainVisible } from "../src/components/core/layout/RemainVisibleHook";
import { startSlide } from "../src/components/core/effects/ItemSlide";
import type { AttachedPlayer } from "../src/components/core/scene/PlayerAttachments";

/** An element with the given attributes. */
const withAttributes = (attributes: Record<string, string>): HTMLElement => {
  const element = document.createElement("div");
  element.id = "npc";
  Object.entries(attributes).forEach(([name, value]) => element.setAttribute(name, value));
  return element;
};

/** Remain visible as parsed from `data-remain-visible` alone. */
const DEFAULTS: RemainVisible = {
  players: true,
  selector: undefined,
  range: { x: [-10, 10] },
  margin: 2,
  threshold: 0.1,
  speed: 25,
  durationMs: undefined,
};

describe("parseRemainVisible", () => {
  afterEach(() => vi.restoreAllMocks());

  it("is off without the attribute, and sensitive to players with defaults when it's empty", () => {
    expect(parseRemainVisible(withAttributes({}))).toBeUndefined();
    expect(parseRemainVisible(withAttributes({ "data-remain-visible": "" }))).toEqual(DEFAULTS);
  });

  it("reads players and a selector, ranges, margin, threshold and timing", () => {
    const parsed = parseRemainVisible(
      withAttributes({
        "data-remain-visible": "players .npc, .rock",
        "data-remain-visible-x": "-5 15",
        "data-remain-visible-z": "0 20",
        "data-remain-visible-margin": "4",
        "data-remain-visible-threshold": "0.5",
        "data-remain-visible-duration-ms": "800",
      }),
    );
    expect(parsed).toEqual({
      ...DEFAULTS,
      selector: ".npc, .rock",
      range: { x: [-5, 15], z: [0, 20] },
      margin: 4,
      threshold: 0.5,
      durationMs: 800,
    });
    expect(parseRemainVisible(withAttributes({ "data-remain-visible": ".npc" }))).toMatchObject({
      players: false,
      selector: ".npc",
    });
  });

  it("warns of bad values and uses the defaults", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const parsed = parseRemainVisible(
      withAttributes({
        "data-remain-visible": "players",
        "data-remain-visible-x": "10 -10",
        "data-remain-visible-threshold": "1.5",
        "data-remain-visible-speed": "0",
      }),
    );
    expect(parsed).toEqual(DEFAULTS);
    expect(warn).toHaveBeenCalledTimes(3);
  });
});

/** A 100 × 100 box with its left edge at `left`. */
const boxFrom = (left: number): Rect => ({ left, top: 0, right: left + 100, bottom: 100 });

describe("coveredProportion", () => {
  it("counts obscurers in front, or on the same plane within the margin, and not behind", () => {
    const front = rectObscurer(boxFrom(50), 60);
    const behind = rectObscurer(boxFrom(50), 40);
    const plane = rectObscurer(boxFrom(50), 49);
    expect(coveredProportion(boxFrom(0), [front], { depth: 50, plane: 2 })).toBe(0.5);
    expect(coveredProportion(boxFrom(0), [behind], { depth: 50, plane: 2 })).toBe(0);
    expect(coveredProportion(boxFrom(0), [plane], { depth: 50, plane: 2 })).toBe(0.5);
  });

  it("caps overlapping obscurers at all of the box", () => {
    expect(
      coveredProportion(boxFrom(0), [rectObscurer(boxFrom(0), 0), rectObscurer(boxFrom(0), 0)], { depth: 0, plane: 0 }),
    ).toBe(1);
  });
});

/** An item at floor depth 50 whose box moves 10 pixels per floor unit across, from a box at `left`. */
const placedAt = (offset: Offset, left = 0): Placement => ({
  offset,
  homeDepth: 50,
  pixelsPerUnit: 10,
  boxAt: (to) => boxFrom(left + 10 * (to.x - offset.x)),
});

describe("needsToMove and clearestOffset", () => {
  const here: Offset = { x: 0, y: 0, z: 0 };

  it("moves only once covered as much as its threshold", () => {
    const config = { ...DEFAULTS, threshold: 0.3 };
    expect(needsToMove(placedAt(here), config, [rectObscurer(boxFrom(80), 60)])).toBe(false);
    expect(needsToMove(placedAt(here), config, [rectObscurer(boxFrom(70), 60)])).toBe(true);
  });

  it("goes to the nearest clear place, keeping its margin clear", () => {
    // Covered on its right: clear 5 units to the left, plus 2 units of margin
    const obscurer = rectObscurer(boxFrom(50), 60);
    expect(clearestOffset(placedAt(here), DEFAULTS, [obscurer])).toEqual({ x: -7, y: 0, z: 0 });
    expect(clearestOffset(placedAt(here), { ...DEFAULTS, margin: 0 }, [obscurer])).toEqual({ x: -5, y: 0, z: 0 });
  });

  it("stays put when nowhere in range is clear", () => {
    const wall = rectObscurer({ left: -1000, top: 0, right: 1000, bottom: 100 }, 60);
    expect(clearestOffset(placedAt(here), DEFAULTS, [wall])).toBeUndefined();
  });

  it("comes back into range, to the nearest clear place inside it", () => {
    const outside = { x: 15, y: 0, z: 0 };
    expect(needsToMove(placedAt(outside), DEFAULTS, [])).toBe(true);
    expect(clearestOffset(placedAt(outside), DEFAULTS, [])).toEqual({ x: 10, y: 0, z: 0 });
  });

  it("moves on y and z when given ranges for them", () => {
    const config = { ...DEFAULTS, range: { z: [0, 10] as const }, margin: 0 };
    const placement: Placement = {
      ...placedAt(here),
      boxAt: (to) => ({ ...boxFrom(0), top: -10 * to.z, bottom: 100 - 10 * to.z }),
    };
    const below = rectObscurer({ left: 0, top: 50, right: 100, bottom: 200 }, 60);
    expect(clearestOffset(placement, config, [below])).toEqual({ x: 0, y: 0, z: 5 });
  });
});

/** The default floor, filling a 1000 × 1000 viewport. */
const VIEW = { corners: DEFAULT_CORNERS, crop: cropPlacement(floorCrop(DEFAULT_CORNERS), false), mirrored: false };
const SIZE = 1000;

/** A box 60 pixels wide and 100 tall, standing where an element's floor attributes put it. */
const boxOf = (element: Element): DOMRect => {
  if (element.id === "viewport" || element.tagName === "CANVAS") return new DOMRect(0, 0, SIZE, SIZE);
  const { x, y } = floorToViewport(VIEW, {
    x: Number(element.getAttribute("data-floor-x") ?? 0),
    y: Number(element.getAttribute("data-floor-y") ?? 0),
  });
  if (element.classList.contains("mouse-feet-avatar")) return new DOMRect(x * SIZE - 20, y * SIZE - 10, 40, 20);
  return new DOMRect(x * SIZE - 30, y * SIZE - 100, 60, 100);
};

describe("useRemainVisible", () => {
  let viewport: HTMLElement;
  const positions = { current: new Map<number, { x: number; y: number }>() };
  const camera: { current: AttachedPlayer[] } = { current: [] };

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "performance"],
    });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
      return boxOf(this);
    });
    Element.prototype.checkVisibility = function (this: Element) {
      return !(this as HTMLElement).hidden;
    };
    viewport = document.createElement("div");
    viewport.id = "viewport";
    document.body.append(viewport);
  });
  afterEach(() => {
    viewport.remove();
    positions.current = new Map();
    camera.current = [];
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  /** Puts an item that must remain visible in the viewport. */
  const npc = (id: string, x: number, more: Record<string, string> = {}) => {
    const element = withAttributes({
      "data-floor-x": String(x),
      "data-floor-y": "50",
      "data-remain-visible": "players .npc",
      "data-remain-visible-duration-ms": "200",
      ...more,
    });
    element.id = id;
    element.className = "npc";
    viewport.append(element);
    return element;
  };
  /** Stands the pointer's feet on the floor. */
  const feetAt = (x: number, y: number) => {
    const feet = withAttributes({ "data-floor-x": String(x), "data-floor-y": String(y) });
    feet.className = "mouse-feet-avatar";
    viewport.append(feet);
    positions.current = new Map([[1, { x, y }]]);
  };
  const xOf = (element: Element) => Number(element.getAttribute("data-floor-x"));
  const start = () =>
    renderHook(() => useRemainVisible({ current: viewport }, VIEW, { positions, camera, mirrored: false }));

  it("steps aside, within its range, from feet in front of it", () => {
    const front = npc("front", 30);
    const elsewhere = npc("elsewhere", 70);
    feetAt(30, 70);
    start();
    vi.advanceTimersByTime(500);
    expect(Math.abs(xOf(front) - 30)).toBeGreaterThan(0);
    expect(Math.abs(xOf(front) - 30)).toBeLessThanOrEqual(10);
    expect(xOf(elsewhere)).toBe(70);
  });

  it("stays put for feet behind it", () => {
    const item = npc("item", 30);
    feetAt(30, 20);
    start();
    vi.advanceTimersByTime(500);
    expect(xOf(item)).toBe(30);
  });

  it("steps aside from a camera player's silhouette in front of it", () => {
    const item = npc("item", 30);
    const at = floorToViewport(VIEW, { x: 30, y: 50 });
    // A 100 × 100 mask over the whole viewport, filled in a band 10 % wide where the item stands
    const mask = new Uint8Array(100 * 100);
    for (let y = 0; y < 100; y++)
      for (let x = Math.round(at.x * 100) - 5; x < Math.round(at.x * 100) + 5; x++) mask[y * 100 + x] = 1;
    viewport.insertAdjacentHTML("beforeend", '<div class="playerWrapper player-1"><canvas></canvas></div>');
    camera.current = [{ number: 1, mask, width: 100, height: 100, position: { x: 30, y: 70 } }];
    start();
    vi.advanceTimersByTime(500);
    expect(xOf(item)).not.toBe(30);
  });

  it("leaves alone items that are hidden or sliding", () => {
    const hidden = npc("hidden", 30);
    hidden.hidden = true;
    const sliding = npc("sliding", 60);
    feetAt(30, 70);
    startSlide(sliding, { y: 50 }, { durationMs: 5000 }, () => undefined);
    feetAt(60, 70);
    start();
    vi.advanceTimersByTime(500);
    expect(xOf(hidden)).toBe(30);
    expect(xOf(sliding)).toBe(60);
  });

  it("moves an item it settles over aside in turn", () => {
    // B stands where A's nearest clear place is, and A minds only players; A, then B, move
    const a = npc("a", 40, { "data-remain-visible": "players", "data-remain-visible-x": "-10 0" });
    const b = npc("b", 32, { "data-remain-visible": ".npc" });
    feetAt(40, 70);
    start();
    vi.advanceTimersByTime(100);
    expect(xOf(b)).toBe(32);
    vi.advanceTimersByTime(1000);
    expect(xOf(a)).toBeLessThan(40);
    expect(xOf(b)).not.toBe(32);
  });

  it("keeps where it went through a re-render that puts it at the same home, not one that moves it", () => {
    const item = npc("item", 30);
    feetAt(30, 70);
    start();
    vi.advanceTimersByTime(500);
    const went = xOf(item);
    const morph = (templateX: string) => {
      const callbacks = keepDodges();
      callbacks.beforeNodeMorphed(item);
      item.setAttribute("data-floor-x", templateX);
      callbacks.afterNodeMorphed(item);
    };
    morph("30");
    expect(xOf(item)).toBe(went);
    morph("80");
    expect(xOf(item)).toBe(80);
  });
});
