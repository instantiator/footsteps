import { afterEach, describe, expect, it, vi } from "vitest";
import { floorValue, floorValueSources, withExpressionsWorkedOut } from "../src/components/core/layout/FloorValues";
import { HORIZON_DISTANCE } from "../src/components/camera/FloorSurfaces";

const walls = { left: 20, right: 30, rear: 40 };
const evaluate = (source: string) => (source === "scale.chest" ? 50 : NaN);
const at = (value: Parameters<typeof floorValue>[0], current?: number) => {
  const worked = withExpressionsWorkedOut(value, evaluate, "test");
  return worked === undefined ? undefined : floorValue(worked, { current, walls }, "test");
};

afterEach(() => vi.restoreAllMocks());

describe("floorValue", () => {
  it("takes numbers as they are, and works out expressions", () => {
    expect(at(115)).toBe(115);
    expect(at("scale.chest")).toBe(50);
  });

  it("places the floor's edges, the scene's walls and the horizon", () => {
    expect([at("left"), at("right"), at("back"), at("front")]).toEqual([0, 100, 0, 100]);
    expect([at("left-wall"), at("right-wall"), at("rear-wall")]).toEqual([-20, 130, -40]);
    expect(at("horizon")).toBe(-HORIZON_DISTANCE);
    expect(floorValue("horizon", { walls: { horizon: 300 } }, "test")).toBe(-300);
  });

  it("offsets from where the item is, or from a place", () => {
    expect(at({ by: -10 }, 60)).toBe(50);
    expect(at({ from: "rear-wall", by: "scale.chest" })).toBe(10);
  });

  it("logs, and gives nothing, for a missing wall, an offset from nowhere, or an expression that isn't a number", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(floorValue("left-wall", { walls: {} }, "here")).toBeUndefined();
    expect(at({ by: 5 })).toBeUndefined();
    expect(at("state.missing")).toBeUndefined();
    expect(error).toHaveBeenCalledTimes(3);
    expect(error.mock.calls[0][0]).toContain("here");
  });
});

describe("floorValueSources", () => {
  it("gives the expressions to compile, but not keywords or numbers", () => {
    expect(
      floorValueSources([
        ["y", "front", "a"],
        ["x", 5, "b"],
        ["z", "scale.chest", "c"],
        ["y", { from: "horizon", by: "state.d" }, "d"],
        ["x", undefined, "e"],
      ]),
    ).toEqual([
      ["scale.chest", "c"],
      ["state.d", "d.by"],
    ]);
  });

  it("rejects a keyword on another axis, and a keyword as an offset's amount", () => {
    expect(() => floorValueSources([["x", "horizon", "to.x"]])).toThrow('to.x: "horizon" isn\'t a place on the x axis');
    expect(() => floorValueSources([["z", { from: "front", by: 1 }, "to.z"]])).toThrow("on the z axis");
    expect(() => floorValueSources([["y", { by: "front" }, "to.y"]])).toThrow("to.y.by");
  });
});
