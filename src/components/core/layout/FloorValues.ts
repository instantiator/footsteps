import {
  GAME_FLOOR_KEYWORDS,
  type GameFloorKeyword,
  type GameFloorValue,
} from "../../../entities/data/scenes/GameEffectData";
import { HORIZON_DISTANCE } from "../../camera/FloorSurfaces";
import type { SceneWalls } from "../weather/WeatherExtent";

/** An axis of a 2.5D scene: across, into the scene, and up from the floor. */
export type FloorAxis = keyof typeof GAME_FLOOR_KEYWORDS;

/** Every floor keyword, of any axis. */
const KEYWORDS: readonly string[] = [...GAME_FLOOR_KEYWORDS.x, ...GAME_FLOOR_KEYWORDS.y];

/** Whether a string names a place on the floor, rather than being an expression. */
const isKeyword = (value: string): value is GameFloorKeyword => KEYWORDS.includes(value);

/** Where each named place is, in floor units, from the scene's walls: undefined for a wall the scene lacks. */
const KEYWORD_VALUES: Record<GameFloorKeyword, (walls: SceneWalls) => number | undefined> = {
  left: () => 0,
  back: () => 0,
  right: () => 100,
  front: () => 100,
  "left-wall": ({ left }) => (left === undefined ? undefined : -left),
  "right-wall": ({ right }) => (right === undefined ? undefined : 100 + right),
  "rear-wall": ({ rear }) => (rear === undefined ? undefined : -rear),
  horizon: ({ horizon }) => -(horizon ?? HORIZON_DISTANCE),
};

/**
 * A floor value with its expressions worked out, as its rule fires: only places on the page are left to work out.
 * @param evaluate works out an expression over the rule's scene and event
 * @returns the value, or undefined (after logging, naming `where`) if an expression isn't a finite number
 */
export const withExpressionsWorkedOut = (
  value: GameFloorValue,
  evaluate: (source: string) => unknown,
  where: string,
): GameFloorValue | undefined => {
  const part = typeof value === "object" ? value.by : value;
  if (typeof part === "number" || isKeyword(part)) return value;
  const amount = evaluate(part);
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    console.error(`${where}: ${part} must work out to a number of floor units, not ${String(amount)}`);
    return undefined;
  }
  return typeof value === "object" ? { ...value, by: amount } : amount;
};

/**
 * A floor value, with its expressions worked out already, in floor units.
 * @param item the item's own value on this axis (`current`), for an offset with no `from`, undefined if it has none;
 * and the walls and horizon of its scene
 * @returns the number, or undefined (after logging, naming `where`) if it names a wall the scene lacks, or is an
 * offset from a value the item lacks
 */
export const floorValue = (
  value: GameFloorValue,
  item: { current?: number; walls: SceneWalls },
  where: string,
): number | undefined => {
  const { current, walls } = item;
  const amount = (part: number | string): number | undefined =>
    typeof part === "number" ? part : isKeyword(part) ? KEYWORD_VALUES[part](walls) : undefined;
  const base = typeof value === "object" ? (value.from === undefined ? current : amount(value.from)) : 0;
  const by = amount(typeof value === "object" ? value.by : value);
  if (base !== undefined && by !== undefined) return base + by;
  console.error(`${where}: ${JSON.stringify(value)} isn't a place in this scene`);
  return undefined;
};

/** Checks that a keyword a floor value names belongs to its axis. */
const checkAxis = (axis: FloorAxis, value: GameFloorValue, where: string): void => {
  const named = typeof value === "object" ? value.from : value;
  if (typeof named !== "string" || !isKeyword(named)) return;
  if (!GAME_FLOOR_KEYWORDS[axis].some((keyword) => keyword === named)) {
    throw new Error(`${where}: "${named}" isn't a place on the ${axis} axis`);
  }
};

/**
 * The expressions in floor values, for compiling as the game loads, checking that each keyword belongs to its axis.
 * @param values each value with its axis and where it is
 * @throws naming where, if a keyword is on the wrong axis or is an offset's amount
 */
export const floorValueSources = (values: [FloorAxis, GameFloorValue | undefined, string][]): [string, string][] =>
  values.flatMap(([axis, value, where]): [string, string][] => {
    if (value === undefined || typeof value === "number") return [];
    checkAxis(axis, value, where);
    if (typeof value === "string") return isKeyword(value) ? [] : [[value, where]];
    if (typeof value.by === "number") return [];
    if (isKeyword(value.by)) throw new Error(`${where}.by: an offset needs an amount, not a place`);
    return [[value.by, `${where}.by`]];
  });

/** A side of an area. */
export type BoundSide = "left" | "right" | "rear" | "front" | "top" | "bottom";

/** The axis each side of an area bounds. */
export const BOUND_AXES: Record<BoundSide, FloorAxis> = {
  left: "x",
  right: "x",
  rear: "y",
  front: "y",
  top: "z",
  bottom: "z",
};

/**
 * The expressions in an area's sides, for compiling as the game loads.
 * @throws naming `where` if it has no sides, a keyword on the wrong axis, or an offset with nothing to be from
 */
export const boundsSources = (
  bounds: Partial<Record<BoundSide, GameFloorValue>>,
  where: string,
): [string, string][] => {
  const sides = (Object.keys(BOUND_AXES) as BoundSide[]).filter((side) => bounds[side] !== undefined);
  if (sides.length === 0) throw new Error(`${where}: an area needs at least one side`);
  const fromNowhere = sides.find((side) => {
    const value = bounds[side];
    return typeof value === "object" && value.from === undefined;
  });
  if (fromNowhere !== undefined) throw new Error(`${where}.${fromNowhere}: an offset needs a place to be from`);
  return floorValueSources(sides.map((side) => [BOUND_AXES[side], bounds[side], `${where}.${side}`]));
};
