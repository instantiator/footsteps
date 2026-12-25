import type { GameActionBase, GameExpressionSource, GameTime } from "./GameSceneData";

/**
 * How long an effect runs: milliseconds (a number, or an expression worked out as the effect starts), or
 * `"indefinite"` to carry on until stopped or its scene ends.
 */
export type GameEffectDuration = GameTime | "indefinite";

/** Who a player effect applies to: the player who fired the rule, or every active player. */
export type GamePlayerChoice = "triggering" | "all";

/** What every effect on elements can have. */
export interface GameItemEffectBase extends GameActionBase {
  /** CSS selector for the elements. Defaults to every item in the shown scenes. */
  target?: string;
  /** How long it runs. */
  durationMs?: GameEffectDuration;
  /** The length of one loop, when `durationMs` is `"indefinite"`: milliseconds, or an expression. */
  cycleMs?: GameTime;
  /** A CSS easing function: how it speeds up and slows down. */
  easing?: string;
}

/** What every effect on players can have. */
export interface GamePlayerEffectBase extends GameActionBase {
  /** Who it applies to. Defaults to `"triggering"`. */
  players?: GamePlayerChoice;
  /** How long it takes. */
  durationMs?: GameEffectDuration;
  /** A CSS easing function: how it speeds up and slows down. */
  easing?: string;
}

/** Shakes elements. Moves each item, never a layer's container, so items can still sort among players. */
export interface GameQuakeEffect extends GameItemEffectBase {
  /** Which effect this is. */
  effect: "quake";
  /** How far to shake horizontally, as a % of the scene's width. Defaults to 0. */
  dx?: number;
  /** How far to shake vertically, as a % of the scene's height. Defaults to 0. */
  dy?: number;
  /** Whether all the items shake with the same motion. If false, each item's motion is random. Defaults to true. */
  consistentMotion?: boolean;
  /** Milliseconds over which it grows from still to full strength at its start. Needs a finite `durationMs`. */
  rampInMs?: number;
  /** Milliseconds over which it dies down to still at its end. Needs a finite `durationMs`. */
  rampOutMs?: number;
}

/** Drops elements off the bottom of the scene, where they stay until it resets. */
export interface GameItemFallEffect extends GameItemEffectBase {
  /** Which effect this is. */
  effect: "item-fall";
}

/** A place in the scene: the element's centre, as % of the scene's width and height. */
export interface GamePositionInScene {
  /** % of the scene's width, from the left. */
  left: number;
  /** % of the scene's height, from the top. */
  top: number;
}

/** An amount from where the element is when the effect starts. */
export interface GamePositionByAmount {
  /** The amount, as % of the scene's width and height. */
  by: GamePositionInScene;
}

/** An amount from the centre of another element. */
export interface GamePositionFromElement extends GamePositionInScene {
  /** CSS selector for the other element. */
  from: string;
}

/** Where an element goes; see the coordinate system in `docs/special-effects.md`. */
export type GameEffectPosition = GamePositionInScene | GamePositionByAmount | GamePositionFromElement;

/** Moves elements, where they stay until their scene resets. */
export interface GameItemMoveEffect extends GameItemEffectBase {
  /** Which effect this is. */
  effect: "item-move";
  /** Where the move begins. Defaults to where the element is now. */
  start?: GameEffectPosition;
  /** Where the move ends. */
  end: GameEffectPosition;
}

/** Places on the floor that floor values can name: its edges, the scene's walls, and the horizon. */
export const GAME_FLOOR_KEYWORDS = {
  /** Across: the floor's left and right edges, and the side walls. */
  x: ["left", "right", "left-wall", "right-wall"],
  /** Into the scene: the floor's back and front edges, the rear wall, and the horizon. */
  y: ["back", "front", "rear-wall", "horizon"],
  /** Up: none; give heights as numbers or expressions over `scale`. */
  z: [],
} as const;

/** A named place on the floor; see {@link GAME_FLOOR_KEYWORDS} for which axis each belongs to. */
export type GameFloorKeyword = (typeof GAME_FLOOR_KEYWORDS)["x" | "y"][number];

/** An amount from the item's own value, or from a named place. */
export interface GameFloorOffset {
  /** The place to measure from. Defaults to where the item is. */
  from?: GameFloorKeyword;
  /** How far, in floor units: a number, or an expression. */
  by: number | GameExpressionSource;
}

/**
 * One coordinate in a 2.5D scene, in floor units: a number, a {@link GameFloorKeyword}, an expression (which can read
 * `scale`, eg. `scale.chest`), or an offset. See floor values in `docs/special-effects.md`.
 */
export type GameFloorValue = number | GameExpressionSource | GameFloorOffset;

/**
 * The places, on each axis, where an item touches an edge of the screen from inside it, at its depth: its side on the
 * screen's left or right, or its top or bottom on the screen's top or bottom. Only a slide's limits take them.
 */
export const GAME_SCREEN_EDGES = {
  /** Across: its left side on the screen's left edge, or its right side on the right edge. */
  x: ["at-left-edge", "at-right-edge"],
  /** Into the scene: none. */
  y: [],
  /** Up: its top on the screen's top edge, or its bottom on the bottom edge. */
  z: ["at-top-edge", "at-bottom-edge"],
} as const;

/** An edge of the screen; see {@link GAME_SCREEN_EDGES} for which axis each belongs to. */
export type GameScreenEdge = (typeof GAME_SCREEN_EDGES)["x" | "z"][number];

/** How far a slide may go on each axis: a number of floor units, a floor keyword, or a screen edge. */
export type GameFloorLimits = Partial<Record<"x" | "y" | "z", number | GameFloorKeyword | GameScreenEdge>>;

/** Where a floor item goes, on any of its axes: across (x), into the scene (y), and up from the floor (z). */
export interface GameFloorPlace {
  /** `data-floor-x`: 0–100 from the floor's left. */
  x?: GameFloorValue;
  /** `data-floor-y`: 0 at the floor's back, 100 at its front; negative towards the horizon. */
  y?: GameFloorValue;
  /** `data-floor-height`: how high above the floor. */
  z?: GameFloorValue;
}

/**
 * Slides elements through a 2.5D scene: moves their floor attributes, and those of every floor item in them, so they
 * grow, shrink and sort by depth as they go, and players reach them where they are drawn. It always runs (even for
 * players who prefer reduced motion), as it is how an item moves, not a flourish, and it needs a `durationMs` that
 * ends.
 */
export interface GameItemSlideEffect extends Omit<GameItemEffectBase, "cycleMs"> {
  /** Which effect this is. */
  effect: "item-slide";
  /** Where the element ends, on one or more axes. Floor items in it keep their distance from it. */
  to: GameFloorPlace;
  /**
   * The least it ends at, on each axis named, eg. `{ "x": "at-left-edge" }` to end wholly on screen. An axis named
   * here and not in `to` stays where it is, unless that is past the limit.
   */
  atLeast?: GameFloorLimits;
  /** The most it ends at, on each axis named, eg. `{ "z": "at-top-edge" }`; as `atLeast`. */
  atMost?: GameFloorLimits;
}

/** One step of a highlight. */
export interface GameHighlightStep {
  /** A CSS `filter`. */
  filter?: string;
  /** A CSS `box-shadow`. */
  shadow?: string;
  /** A CSS `outline`. */
  outline?: string;
  /**
   * How long the step takes. Defaults to 1000.
   *
   * @minimum 0
   */
  durationMs?: number;
  /** A CSS easing function: how the step's styles build. Without one, they apply at full strength throughout. */
  easing?: string;
}

/** Plays a series of styles on elements, which then return to their own styles. */
export interface GameHighlightEffect extends Omit<GameItemEffectBase, "cycleMs" | "easing"> {
  /** Which effect this is. */
  effect: "highlight";
  /** The styles, in order. */
  sequence: GameHighlightStep[];
}

/** Drops players off the scene. They are removed once they have gone. */
export interface GamePlayerFallEffect extends GamePlayerEffectBase {
  /** Which effect this is. */
  effect: "player-fall";
}

/** The range of directions a player spinning away may leave in. */
export interface GameEffectAngle {
  /** Degrees on screen: 0 is straight up, 90 is right, and -90 is left. */
  min: number;
  /** Degrees on screen, as for `min`. */
  max: number;
}

/** How something spins away off the scene. */
export interface GameSpinAwayOptions {
  /** The directions they may leave in; one is picked at random. Defaults to -60 to 60. */
  angle?: GameEffectAngle;
  /**
   * How much bigger or smaller they are by the time they are off-screen, as a multiple above 0. Defaults to 1.
   */
  zoom?: number;
  /**
   * How opaque they are by the time they are off-screen. Defaults to 1.
   *
   * @minimum 0
   * @maximum 1
   */
  opacity?: number;
  /** How many times they turn on the way. The direction is random. Defaults to 2. */
  rotations?: number;
}

/** Knocks players off the scene, turning as they go. They are removed once they have gone. */
export interface GamePlayerSpinAwayEffect extends GamePlayerEffectBase, GameSpinAwayOptions {
  /** Which effect this is. */
  effect: "player-spin-away";
}

/** Knocks elements off the scene, turning as they go, where they stay until it resets. */
export interface GameItemSpinAwayEffect extends GameItemEffectBase, GameSpinAwayOptions {
  /** Which effect this is. */
  effect: "item-spin-away";
  /**
   * The point they turn about: `anchor`, the point a floor item stands on (or a 2D element's own origin), or `centre`,
   * the middle of how they are drawn. Defaults to `anchor`.
   */
  pivot?: "anchor" | "centre";
}

/** Hides players, or shows them again. They are still active, and can still interact. */
export interface GamePlayerOpacityEffect extends GamePlayerEffectBase {
  /** Which effect this is. */
  effect: "player-invisible" | "player-visible";
}

/** How static looks and builds: blocks made transparent, like a detuned TV. */
export interface GameStaticOptions {
  /**
   * The size of each block of static, as a % of the scene's width, above 0. Defaults to 0.5.
   */
  pixelSize?: number;
  /**
   * The target proportion of the pixels made transparent. Defaults to 0.5.
   *
   * @minimum 0
   * @maximum 1
   */
  proportion?: number;
  /**
   * How long it takes to reach `proportion`, and to fade away again. Defaults to 500.
   *
   * @minimum 0
   */
  easeMs?: number;
  /**
   * How long it takes to fade away, if not `easeMs`: with `easeMs` 0, it starts fully in static and fades back in.
   *
   * @minimum 0
   */
  easeOutMs?: number;
}

/** Makes players look partly transparent, like a detuned TV. They are still active, and can still interact. */
export interface GamePlayerStaticEffect extends GamePlayerEffectBase, GameStaticOptions {
  /** Which effect this is. */
  effect: "player-static";
}

/** Makes elements look partly transparent, like a detuned TV, as `player-static` does players. */
export interface GameItemStaticEffect extends GameItemEffectBase, GameStaticOptions {
  /** Which effect this is. */
  effect: "item-static";
}

/** Stops players in place until `player-unfreeze`. They are still active, but can't interact. Applies at once. */
export interface GamePlayerFreezeEffect extends GameActionBase {
  /** Which effect this is. */
  effect: "player-freeze";
  /** Who it applies to. Defaults to `"triggering"`. */
  players?: GamePlayerChoice;
}

/** Returns frozen players to the live camera. Applies at once. */
export interface GamePlayerUnfreezeEffect extends GameActionBase {
  /** Which effect this is. */
  effect: "player-unfreeze";
  /** Who it applies to. Defaults to `"triggering"`. */
  players?: GamePlayerChoice;
}

/** Returns players to normal, whatever has happened to them. `"all"` includes removed players. */
export interface GamePlayerRestoreEffect extends GameActionBase {
  /** Which effect this is. */
  effect: "player-restore";
  /** Who it applies to. Defaults to `"triggering"`. */
  players?: GamePlayerChoice;
  /** How long they take to fade back in. Defaults to 500. */
  durationMs?: GameEffectDuration;
}

/** Ends effects before their scene does. An item returns to where its template puts it. */
export interface GameStopEffect extends GameActionBase {
  /** Which effect this is. */
  effect: "stop";
  /** CSS selector for the elements. Defaults to every item in the shown scenes. */
  target?: string;
  /** The players to stop effects on, instead of `target`. */
  players?: GamePlayerChoice;
  /** The effect to stop. Defaults to all of them. */
  stop?: string;
}

/** An item effect, a player effect, or stopping one. */
export type GameEffect =
  | GameQuakeEffect
  | GameItemFallEffect
  | GameItemMoveEffect
  | GameItemSlideEffect
  | GameItemSpinAwayEffect
  | GameItemStaticEffect
  | GameHighlightEffect
  | GamePlayerFallEffect
  | GamePlayerSpinAwayEffect
  | GamePlayerOpacityEffect
  | GamePlayerStaticEffect
  | GamePlayerFreezeEffect
  | GamePlayerUnfreezeEffect
  | GamePlayerRestoreEffect
  | GameStopEffect;

/** The times an effect runs to, once worked out from any expressions. */
interface ResolvedTimes {
  durationMs: number | "indefinite";
  cycleMs: number;
}

/** An effect as it plays: its times worked out from any expressions, as numbers. */
export type Resolved<E> = E extends unknown ? Omit<E, keyof ResolvedTimes> & Partial<ResolvedTimes> : never;

/** Any effect, as it plays. */
export type ResolvedEffect = Resolved<GameEffect>;

/** The name of an effect. */
export type GameEffectName = GameEffect["effect"];

/** The name of every effect. */
export const GAME_EFFECT_NAMES = [
  "quake",
  "item-fall",
  "item-move",
  "item-slide",
  "item-spin-away",
  "item-static",
  "highlight",
  "player-fall",
  "player-spin-away",
  "player-invisible",
  "player-visible",
  "player-static",
  "player-freeze",
  "player-unfreeze",
  "player-restore",
  "stop",
] as const satisfies readonly GameEffectName[];
