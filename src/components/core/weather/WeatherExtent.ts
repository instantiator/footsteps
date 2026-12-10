import { HORIZON_DISTANCE } from "../../camera/FloorSurfaces";
import type { GameWeatherExtentData } from "../../../entities/data/scenes/GameWeatherData";
import { parseSurface } from "../layout/FloorSurfacePlacement";

/**
 * The floor area weather covers, in floor units. An edge at ±Infinity reaches on to the screen's edge, as `fill` does.
 * `back` is negative behind the floor's back edge.
 */
export interface WeatherArea {
  /** The left edge's x. */
  left: number;
  /** The rear edge's y. */
  back: number;
  /** The right edge's x. */
  right: number;
  /** The front edge's y. */
  front: number;
}

/** How far beyond the floor the scene's walls and horizon stand, in floor units: what extents' keywords refer to. */
export interface SceneWalls {
  /** The left wall's distance, if there is one. */
  left?: number;
  /** The right wall's distance, if there is one. */
  right?: number;
  /** The rear wall's distance, if there is one. */
  rear?: number;
  /** The horizon background's distance, if there is one. */
  horizon?: number;
}

/** The area 2D weather covers: the whole scene, with the floor taken as its bottom 8%. */
export const SCENE_AREA_2D: WeatherArea = { left: 0, back: 92, right: 100, front: 100 };

/**
 * How far one side reaches out from the floor, from its keyword or number, or the wall that side by default. With no
 * wall, a side is open: it reaches the screen's edge, or the horizon at the rear.
 */
const reach = (value: number | string | undefined, wall: number | undefined, open: number): number => {
  if (typeof value === "number") return value;
  if (value === "fill") return Infinity;
  if (value === "horizon" || wall === undefined) return open;
  return wall;
};

/**
 * The area weather covers in a 2.5D scene: each side out to its extent, or by default to the first wall that side,
 * else to the screen's edge (left and right) or the horizon (rear). The front always reaches the bottom of the screen
 * unless a number is given. A keyword naming a wall the scene lacks falls back to the default without a wall.
 */
export const weatherArea = (extent: GameWeatherExtentData = {}, walls: SceneWalls = {}): WeatherArea => {
  const horizon = walls.horizon ?? HORIZON_DISTANCE;
  return {
    left: -reach(extent.left, walls.left, Infinity),
    right: 100 + reach(extent.right, walls.right, Infinity),
    back: -reach(extent.rear, walls.rear, horizon),
    front: 100 + (typeof extent.front === "number" ? extent.front : Infinity),
  };
};

/** The distance of the first surface of a class among an element's descendants, if there is one. */
const distanceOf = (root: Element, kind: string): number | undefined => {
  const surface = root.querySelector(`.${kind}`);
  return surface ? parseSurface(surface)?.distance : undefined;
};

/** The walls and horizon the scenes inside `root` show. */
export const wallsIn = (root: Element): SceneWalls => ({
  left: distanceOf(root, "left-wall"),
  right: distanceOf(root, "right-wall"),
  rear: distanceOf(root, "rear-wall"),
  horizon: distanceOf(root, "horizon-background"),
});
