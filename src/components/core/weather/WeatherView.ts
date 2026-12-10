import {
  floorHomography,
  imagePointForViewport,
  viewportPointForImage,
  type FloorView,
  type MaskSize,
} from "../../camera/FloorGeometry";
import type { Point } from "../../../vision/VisionTypes";
import { SCENE_AREA_2D, type WeatherArea } from "./WeatherExtent";
import type { WeatherField } from "./WeatherParticles";

/** Where a point in the air appears on screen, in pixels, and how many pixels one unit spans there. */
export interface Projected {
  /** Pixels from the left. */
  x: number;
  /** Pixels from the top. */
  y: number;
  /** Pixels per floor unit (2.5D) or % of the scene's height (2D) at this point. */
  unit: number;
}

/** How a scene's weather is mapped to the screen, and where it may fall. */
export interface WeatherView extends WeatherField {
  /** Where a point `h` above floor point (x, y) appears. */
  project: (x: number, y: number, h: number) => Projected;
}

/** Tries a random screen point this many times to find one on the area before giving up for this particle. */
const LANDING_TRIES = 8;

/** Whether a floor point is inside an area. */
const inside = ({ x, y }: Point, { left, back, right, front }: WeatherArea) =>
  Number.isFinite(x) && Number.isFinite(y) && x >= left && x <= right && y >= back && y <= front;

/** A 2D scene's weather view: the floor is the scene's bottom strip, and heights are % of the scene's height. */
export const view2D = ({ width, height }: MaskSize): WeatherView => ({
  project: (x, y, h) => ({ x: (x / 100) * width, y: ((y - h) / 100) * height, unit: height / 100 }),
  landing: (random) => ({
    x: SCENE_AREA_2D.left + random() * (SCENE_AREA_2D.right - SCENE_AREA_2D.left),
    y: SCENE_AREA_2D.back + random() * (SCENE_AREA_2D.front - SCENE_AREA_2D.back),
  }),
  topAt: ({ y }) => y + 2,
});

/**
 * A 2.5D scene's weather view over an area of the floor. The floor's projection is worked out once, rather than per
 * particle as `floorToViewport` would. Landing points are sampled evenly on screen, not on the floor, so the far
 * distance isn't crowded with particles too small to see.
 */
export const view25D = ({ corners, crop, mirrored }: FloorView, size: MaskSize, area: WeatherArea): WeatherView => {
  const homography = floorHomography(corners);
  const flip = ({ x, y }: Point): Point => ({ x: mirrored ? 100 - x : x, y });
  const toScreen = (floor: Point): Point => {
    const { x, y } = viewportPointForImage(homography.toImage(flip(floor)), crop, mirrored);
    return { x: x * size.width, y: y * size.height };
  };
  const toFloor = ({ x, y }: Point): Point =>
    flip(homography.toFloor(imagePointForViewport({ x: x / size.width, y: y / size.height }, crop, mirrored)));
  const unitAt = (x: number, y: number, base: Point) => {
    const next = toScreen({ x: x + 1, y });
    return Math.hypot(next.x - base.x, next.y - base.y);
  };
  // The rear edge's line, carried across the screen: nothing above it is in front of the horizon
  const [a, b] = [toScreen({ x: 0, y: area.back }), toScreen({ x: 100, y: area.back })];
  const rearAt = (x: number) => a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
  const top = Math.max(0, Math.min(rearAt(0), rearAt(size.width)));
  const project = (x: number, y: number, h: number): Projected => {
    const base = toScreen({ x, y });
    const unit = unitAt(x, y, base);
    return { x: base.x, y: base.y - h * unit, unit };
  };
  return {
    project,
    landing: (random) => {
      for (let tries = 0; tries < LANDING_TRIES; tries++) {
        const floor = toFloor({ x: random() * size.width, y: top + random() * (size.height - top) });
        if (inside(floor, area)) return floor;
      }
      return undefined;
    },
    topAt: ({ x, y }) => {
      const { y: screenY, unit } = project(x, y, 0);
      return screenY / unit + 2;
    },
  };
};
