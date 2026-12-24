import type { Rect } from "../../camera/FloorGeometry";
import type { FloorAxis } from "./FloorValues";
import { numberOf } from "./FloorSurfacePlacement";

/** The attribute that turns remain visible on for a floor item, and says what it is sensitive to. */
export const REMAIN_VISIBLE_ATTRIBUTE = "data-remain-visible";

/** The axes remain visible can move an item on. */
const AXES: readonly FloorAxis[] = ["x", "y", "z"];

/** An offset from an item's home, in floor units, on each axis. */
export type Offset = Record<FloorAxis, number>;

/** How an item that must remain visible moves aside when something obscures it, from its attributes. */
export interface RemainVisible {
  /** Whether players (the camera's, or the pointer's feet) obscure it. */
  players: boolean;
  /** The elements that obscure it, if any. */
  selector?: string;
  /** How far from home it may go on each axis that moves, in floor units. */
  range: Partial<Record<FloorAxis, readonly [number, number]>>;
  /** How clear of what obscures it a new place must be, in floor units. */
  margin: number;
  /** The proportion of its box (0–1) that must be covered for it to count as obscured. */
  threshold: number;
  /** How fast it moves, in floor units a second; ignored if `durationMs` is set. */
  speed: number;
  /** How long each move takes, if set. */
  durationMs?: number;
}

/** The range when no axis is given one: a little way either side. */
const DEFAULT_RANGE = { x: [-10, 10] } as const;
const DEFAULT_MARGIN = 2;
const DEFAULT_THRESHOLD = 0.1;
const DEFAULT_SPEED = 25;

/** A range from `"min max"`, or undefined (after a warning naming `where`) unless that is two ordered numbers. */
const rangeOf = (value: string, where: string): readonly [number, number] | undefined => {
  const [min, max, extra] = value.trim().split(/\s+/).map(numberOf);
  if (min !== undefined && max !== undefined && extra === undefined && min <= max) return [min, max];
  console.warn(`${where}: "${value}" must be two numbers, smallest first`);
  return undefined;
};

/** A number attribute that must be at least `min` (and at most `max`), or undefined (after a warning) if it isn't. */
const boundedOf = (element: Element, name: string, min: number, max = Infinity): number | undefined => {
  const value = element.getAttribute(name);
  if (value === null) return undefined;
  const number = numberOf(value);
  if (number !== undefined && number >= min && number <= max) return number;
  console.warn(`#${element.id} ${name}: "${value}" must be a number from ${min}${max < Infinity ? ` to ${max}` : ""}`);
  return undefined;
};

/**
 * How an element remains visible, from its `data-remain-visible*` attributes (game content), with defaults for any
 * missing or invalid; undefined if it doesn't. The main attribute lists `players` and/or a CSS selector of elements.
 */
export const parseRemainVisible = (element: Element): RemainVisible | undefined => {
  const value = element.getAttribute(REMAIN_VISIBLE_ATTRIBUTE);
  if (value === null) return undefined;
  const [first = "", ...rest] = value.trim().split(/\s+/);
  const players = first === "" || first === "players";
  const selector = (players ? rest : [first, ...rest]).join(" ") || undefined;
  const range = Object.fromEntries(
    AXES.flatMap((axis) => {
      const name = `${REMAIN_VISIBLE_ATTRIBUTE}-${axis}`;
      const given = element.getAttribute(name);
      const parsed = given === null ? undefined : rangeOf(given, `#${element.id} ${name}`);
      return parsed ? [[axis, parsed]] : [];
    }),
  );
  return {
    players,
    selector,
    range: Object.keys(range).length > 0 ? range : DEFAULT_RANGE,
    margin: boundedOf(element, `${REMAIN_VISIBLE_ATTRIBUTE}-margin`, 0) ?? DEFAULT_MARGIN,
    threshold: boundedOf(element, `${REMAIN_VISIBLE_ATTRIBUTE}-threshold`, 0, 1) ?? DEFAULT_THRESHOLD,
    speed: boundedOf(element, `${REMAIN_VISIBLE_ATTRIBUTE}-speed`, Number.MIN_VALUE) ?? DEFAULT_SPEED,
    durationMs: boundedOf(element, `${REMAIN_VISIBLE_ATTRIBUTE}-duration-ms`, 0),
  };
};

/** Something that may obscure an item: how far forward it stands, and how much of a box it covers. */
export interface Obscurer {
  /** Its floor y: it obscures only items behind it or on its plane. */
  depth: number;
  /** How many square pixels of a screen box it covers. */
  covers: (box: Rect) => number;
}

/** The square pixels of a box. */
const areaOf = ({ left, top, right, bottom }: Rect): number => Math.max(0, right - left) * Math.max(0, bottom - top);

/** An obscurer covering a screen rectangle. */
export const rectObscurer = (rect: Rect, depth: number): Obscurer => ({
  depth,
  covers: (box) =>
    areaOf({
      left: Math.max(box.left, rect.left),
      top: Math.max(box.top, rect.top),
      right: Math.min(box.right, rect.right),
      bottom: Math.min(box.bottom, rect.bottom),
    }),
});

/** Where a box stands in depth, for what is in front of it. */
interface Depth {
  /** Its floor y. */
  depth: number;
  /** How close in floor y an obscurer behind it counts as on its plane. */
  plane: number;
  /** What to count cover in: the box itself if not given, or the box with its margin. */
  around?: Rect;
}

/**
 * How much of a box is covered by the obscurers in front of it or on its plane, 0–1.
 * ponytail: overlapping obscurers are counted twice, capped at all of it; that errs towards moving.
 */
export const coveredProportion = (
  box: Rect,
  obscurers: readonly Obscurer[],
  { depth, plane, around = box }: Depth,
): number => {
  const area = areaOf(box);
  if (area === 0) return 0;
  const covered = obscurers
    .filter((obscurer) => obscurer.depth >= depth - plane)
    .reduce((sum, obscurer) => sum + obscurer.covers(around), 0);
  return Math.min(1, covered / area);
};

/** Whether an offset is inside a range on every axis (axes without a range must stay at 0). */
export const isInRange = (offset: Offset, range: RemainVisible["range"]): boolean =>
  AXES.every((axis) => {
    const bounds = range[axis];
    return bounds ? offset[axis] >= bounds[0] && offset[axis] <= bounds[1] : offset[axis] === 0;
  });

/** Every whole-unit offset in a range, nearest `from` first. */
const candidates = (from: Offset, range: RemainVisible["range"]): Offset[] => {
  const steps = (axis: FloorAxis): number[] => {
    const bounds = range[axis];
    if (!bounds) return [0];
    const values: number[] = [];
    for (let value = Math.ceil(bounds[0]); value <= Math.floor(bounds[1]); value++) values.push(value);
    return values;
  };
  const all = steps("x").flatMap((x) => steps("y").flatMap((y) => steps("z").map((z) => ({ x, y, z }))));
  const distance = (offset: Offset) => Math.hypot(offset.x - from.x, offset.y - from.y, offset.z - from.z);
  return all.sort((a, b) => distance(a) - distance(b));
};

/** Where an item that must remain visible is now, and how to measure it elsewhere. */
export interface Placement {
  /** Its offset from home now. */
  offset: Offset;
  /** Its floor y at home. */
  homeDepth: number;
  /** Its screen box at an offset from home. */
  boxAt: (offset: Offset) => Rect;
  /** How many screen pixels a floor unit is, near it, for its margin. */
  pixelsPerUnit: number;
}

/** A box grown by `by` pixels on every side. */
const grown = ({ left, top, right, bottom }: Rect, by: number): Rect => ({
  left: left - by,
  top: top - by,
  right: right + by,
  bottom: bottom + by,
});

/** Whether an item is obscured where it is now, or out of its range. */
export const needsToMove = (
  { offset, homeDepth, boxAt }: Placement,
  config: RemainVisible,
  obscurers: readonly Obscurer[],
): boolean =>
  !isInRange(offset, config.range) ||
  coveredProportion(boxAt(offset), obscurers, { depth: homeDepth + offset.y, plane: config.margin }) >=
    config.threshold;

/**
 * The nearest offset in range where the item is not obscured, counting cover within its margin as on it; undefined
 * if there is none or it is already there.
 */
export const clearestOffset = (
  placement: Placement,
  config: RemainVisible,
  obscurers: readonly Obscurer[],
): Offset | undefined => {
  const { offset, homeDepth, boxAt, pixelsPerUnit } = placement;
  const margin = config.margin * pixelsPerUnit;
  const clear = candidates(offset, config.range).find((candidate) => {
    const box = boxAt(candidate);
    const depth = homeDepth + candidate.y;
    return (
      coveredProportion(box, obscurers, { depth, plane: config.margin, around: grown(box, margin) }) < config.threshold
    );
  });
  return clear && AXES.some((axis) => clear[axis] !== offset[axis]) ? clear : undefined;
};
