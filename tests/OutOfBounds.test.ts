import { describe, expect, it } from "vitest";
import { isOutside } from "../src/components/core/effects/OutOfBoundsHook";
import { boundsSources } from "../src/components/core/layout/FloorValues";

/** An element from HTML. */
const made = (html: string) => {
  const holder = document.createElement("div");
  holder.innerHTML = html;
  return holder.firstElementChild!;
};

/** Limits for some sides; the rest unbounded. */
const limits = (sides: Record<string, number>) => (side: string) => sides[side];

describe("isOutside", () => {
  it("is outside past the front or behind the rear, by the element's own depth", () => {
    const item = made('<i data-floor-y="120"></i>');
    expect(isOutside(item, limits({ front: 115 }))).toBe(true);
    expect(isOutside(item, limits({ front: 125 }))).toBe(false);
    expect(isOutside(item, limits({ rear: 130 }))).toBe(true);
  });

  it("measures a wrapper by its first floor item with a value on each axis", () => {
    const copy = made(
      '<div><i data-floor-x="50" data-floor-y="0"></i><i data-floor-y="0" data-floor-height="40"></i></div>',
    );
    expect(isOutside(copy, limits({ top: 30 }))).toBe(true);
    expect(isOutside(copy, limits({ bottom: 50 }))).toBe(true);
    expect(isOutside(copy, limits({ left: 0, right: 100, top: 50, bottom: 10 }))).toBe(false);
    expect(isOutside(copy, limits({ right: 40 }))).toBe(true);
  });

  it("ignores sides it has no value for, or whose limit can't be worked out", () => {
    const item = made('<i data-floor-y="50"></i>');
    expect(isOutside(item, limits({ left: 60, top: 0 }))).toBe(false);
    expect(isOutside(item, () => undefined)).toBe(false);
  });
});

describe("boundsSources", () => {
  it("gives each side's expressions, on its axis", () => {
    expect(boundsSources({ front: 115, rear: "horizon", top: "scale.person" }, "on")).toEqual([
      ["scale.person", "on.top"],
    ]);
  });

  it("rejects an area with no sides, a place on another axis, and an offset from nowhere", () => {
    expect(() => boundsSources({}, "on")).toThrow("on: an area needs at least one side");
    expect(() => boundsSources({ left: "horizon" }, "on")).toThrow('on.left: "horizon" isn\'t a place on the x axis');
    expect(() => boundsSources({ front: { by: 5 } }, "on")).toThrow("on.front: an offset needs a place to be from");
  });
});
