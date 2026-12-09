import { describe, expect, it } from "vitest";
import { DEFAULT_CORNERS, cropPlacement, floorCrop } from "../src/components/camera/FloorGeometry";
import { HORIZON_DISTANCE } from "../src/components/camera/FloorSurfaces";
import { SCENE_AREA_2D, weatherArea, wallsIn } from "../src/components/core/weather/WeatherExtent";
import { view25D, view2D } from "../src/components/core/weather/WeatherView";

describe("weather extents", () => {
  it("stops at the walls by default", () => {
    expect(weatherArea(undefined, { left: 5, right: 10, rear: 20 })).toEqual({
      left: -5,
      right: 110,
      back: -20,
      front: Infinity,
    });
  });

  it("reaches the screen's edges and the horizon without walls", () => {
    expect(weatherArea()).toEqual({ left: -Infinity, right: Infinity, back: -HORIZON_DISTANCE, front: Infinity });
    expect(weatherArea(undefined, { horizon: 300 }).back).toBe(-300);
  });

  it("follows fill, horizon, wall keywords and numbers", () => {
    const walls = { left: 5, right: 10, rear: 20, horizon: 300 };
    expect(weatherArea({ left: "fill", right: 3, rear: "horizon", front: 0 }, walls)).toEqual({
      left: -Infinity,
      right: 103,
      back: -300,
      front: 100,
    });
    expect(weatherArea({ rear: "rear-wall", left: "left-wall", right: "right-wall" }, walls)).toMatchObject({
      left: -5,
      right: 110,
      back: -20,
    });
  });

  it("finds a scene's walls in its template", () => {
    document.body.innerHTML = `<div class="templateBody">
      <div class="left-wall" data-wall-distance="8"></div><div class="rear-wall" data-wall-distance="30"></div>
    </div>`;
    expect(wallsIn(document.body)).toEqual({ left: 8, right: undefined, rear: 30, horizon: undefined });
  });

  it("covers the whole scene in 2D, ignoring extents", () => {
    const view = view2D({ width: 1000, height: 500 });
    for (let i = 0; i < 20; i++) {
      const { x, y } = view.landing(Math.random)!;
      expect(x).toBeGreaterThanOrEqual(SCENE_AREA_2D.left);
      expect(y).toBeGreaterThanOrEqual(SCENE_AREA_2D.back);
    }
    expect(view.project(50, 100, 0)).toEqual({ x: 500, y: 500, unit: 5 });
  });

  it("lands 2.5D weather only inside its area, and raises points above the floor", () => {
    const crop = cropPlacement(floorCrop(DEFAULT_CORNERS), false);
    const floor = { corners: DEFAULT_CORNERS, crop, mirrored: false };
    const view = view25D(floor, { width: 1600, height: 900 }, { left: 0, right: 100, back: 0, front: 100 });
    for (let i = 0; i < 50; i++) {
      const point = view.landing(Math.random);
      if (!point) continue;
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThanOrEqual(100);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(100);
    }
    const ground = view.project(50, 50, 0);
    expect(view.project(50, 50, 10).y).toBeLessThan(ground.y);
    expect(view.project(50, 90, 0).unit).toBeGreaterThan(view.project(50, 10, 0).unit);
  });
});
