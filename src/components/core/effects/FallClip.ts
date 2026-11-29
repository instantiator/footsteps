/**
 * Falling into the floor (camera session 2, G11): a falling player is hidden below a line along the floor, so they
 * drop into it where they stood, and shrink a little as they go.
 *
 * - On a load-bearing floor area, the line is their own floor line: they sink into the floor.
 * - Elsewhere (a pit), it is the first load-bearing floor in front of them: they fall behind it.
 * - With nothing load-bearing in front, nothing hides them.
 *
 * `ponytail:` one straight line, so the tiles either side of a pit narrower than the player don't hide them; clip to
 * the tiles' own shapes if a game needs that.
 */
import _ from "lodash";
import type { Point } from "../../../vision/VisionTypes";
import { imageForScreenFloor } from "../../camera/FloorGeometry";
import type { FloorArea } from "../../camera/FloorSurfaces";
import type { PlayerPlacement } from "../../camera/PlayerRegistry";
import { FLOOR_AREA_ATTRIBUTE } from "../layout/FloorSurfaceClasses";
import { parseFloorArea } from "../layout/FloorSurfacePlacement";

/** A floor area, and whether it holds a player up. */
export interface FloorTile {
  /** Where it is on the floor. */
  area: FloorArea;
  /** Whether a player on it stands on it, rather than falling through. */
  loadBearing: boolean;
}

/** The attribute that marks a floor area as holding a player up. */
export const LOAD_BEARING_ATTRIBUTE = "data-floor-load-bearing";

/** How finely the floor in front of a player is searched for something load-bearing, in floor units. */
const SEARCH_STEP = 0.5;

/** Whether the topmost tile at a floor point (the last in document order) holds a player up. */
const loadBearingAt = ({ x, y }: Point, tiles: FloorTile[]): boolean => {
  const top = _.findLast(tiles, ({ area }) => x >= area.left && x <= area.right && y >= area.back && y <= area.front);
  return top?.loadBearing === true;
};

/**
 * The floor y to hide a falling player below: theirs if they stand on something load-bearing, else the first
 * load-bearing floor in front of them at their x; undefined if there is none.
 */
export const fallClipLine = (position: Point, tiles: FloorTile[]): number | undefined => {
  for (let y = position.y; y <= 100; y += SEARCH_STEP) {
    if (loadBearingAt({ x: position.x, y }, tiles)) return y;
  }
  return undefined;
};

/** The floor areas in a page or part of it, in document order, and which hold a player up. */
export const floorTilesIn = (root: ParentNode): FloorTile[] =>
  [...root.querySelectorAll(`[${FLOOR_AREA_ATTRIBUTE}]`)].flatMap((element) => {
    const area = parseFloorArea(element.getAttribute(FLOOR_AREA_ATTRIBUTE));
    return area ? [{ area, loadBearing: element.hasAttribute(LOAD_BEARING_ATTRIBUTE) }] : [];
  });

/**
 * The line to hide a falling player below, in image fractions: along the floor at {@link fallClipLine}'s y; level
 * across the image without a floor's corners; none if nothing load-bearing is in front of them.
 */
export const fallLine = (
  { where, floor: { corners, mirrored } }: PlayerPlacement,
  tiles: FloorTile[],
): [Point, Point] | undefined => {
  const y = fallClipLine(where.position, tiles);
  if (y === undefined) return undefined;
  if (!corners)
    return [
      { x: 0, y: y / 100 },
      { x: 1, y: y / 100 },
    ];
  return [imageForScreenFloor(corners, { x: 0, y }, mirrored), imageForScreenFloor(corners, { x: 100, y }, mirrored)];
};

/** How a fall moves the player, in fractions of their wrapper. */
export interface FallMotion {
  /** The point that stays put as they shrink: their feet. */
  origin: Point;
  /** How far down they fall, by the end. */
  distance: number;
  /** How large they are by the end. */
  scale: number;
}

/** How many steps the clip is worked out at; the browser draws straight between them. */
const CLIP_STEPS = 10;

/** A line's y at an x, from two points on it. */
const yAt = ([from, to]: [Point, Point], x: number): number =>
  from.x === to.x ? from.y : from.y + ((to.y - from.y) * (x - from.x)) / (to.x - from.x);

/** A fraction of the wrapper as a CSS percentage. */
const percent = (fraction: number) => `${(fraction * 100).toFixed(2)}%`;

/**
 * The fall's keyframes: down and smaller, about the feet, and, if a line is given, a `clip-path` that hides whatever
 * has passed below the line, which stays still on screen as they move.
 * @param line the line to hide them below, in fractions of their wrapper; none for no clip
 */
export const fallKeyframes = ({ origin, distance, scale }: FallMotion, line?: [Point, Point]): Keyframe[] =>
  _.range(CLIP_STEPS + 1).map((step) => {
    const progress = step / CLIP_STEPS;
    const [down, size] = [distance * progress, 1 + (scale - 1) * progress];
    const frame: Keyframe = { offset: progress, translate: `0 ${percent(down)}`, scale: String(size) };
    if (!line) return frame;
    // A point on screen, moved back to where it is in the wrapper before the fall moved and shrank it
    const local = (x: number) => ({
      x: origin.x + (x - origin.x) / size,
      y: origin.y + (yAt(line, x) - down - origin.y) / size,
    });
    const [left, right] = [local(-1), local(2)];
    frame.clipPath = `polygon(-1000% -1000%, 1000% -1000%, ${percent(right.x)} ${percent(right.y)}, ${percent(left.x)} ${percent(left.y)})`;
    return frame;
  });
