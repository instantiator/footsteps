/** What makes a scene's rules fire: interactions, animations, effects, expressions, time, named events, videos and QR codes. */
import type { GameFloorValue } from "./GameEffectData";
import type { GameQrTrigger } from "./GameQrData";
import type { GameExpressionSource, GameInteraction } from "./GameSceneData";
import type { GameVideoPassesTrigger } from "./GameVideoData";

/** A player (or a click) interacting with an element of the scene. */
export interface GameInteractTrigger {
  /** The interactions that fire the rule. */
  interact: GameInteraction | GameInteraction[];
  /**
   * CSS selector for the elements, eg. `#door` or `.lava`. May be left out for `jump` alone, which then fires on every
   * landing; every other interaction needs it, as checked when the game loads.
   */
  target?: string;
  /**
   * `near-enter` and `near-exit` only, which need it: how close counts as near. The distance from the centre of the
   * element to the closest part of the player's silhouette, as a % of the scene's width.
   *
   * @minimum 0
   */
  within?: number;
  /**
   * Camera interactions only: the fraction of the body part that must be inside the element (0–1). Defaults to 1.
   *
   * @minimum 0
   * @maximum 1
   */
  threshold?: number;
  /** Camera interactions only: also fire when the element is covered by another element. Defaults to false. */
  includeCovered?: boolean;
  /**
   * Entering interactions only (`mouse-enter` and the camera's `-enter`s): fire once the player has stayed over the
   * element this many milliseconds, rather than as they arrive.
   *
   * @minimum 0
   */
  holdMs?: number;
}

/** A CSS animation ending on an element of the scene. */
export interface GameAnimationEndTrigger {
  /** The animation's name, as in `@keyframes`. */
  animationEnd: string;
  /** CSS selector for the elements. */
  target: string;
}

/** A CSS transition ending on an element of the scene. */
export interface GameTransitionEndTrigger {
  /** The transitioned CSS property, eg. `left`. */
  transitionEnd: string;
  /** CSS selector for the elements. */
  target: string;
}

/** An effect finishing. Not when ended early by `stop`, or by its scene closing or resetting. */
export interface GameEffectEndTrigger {
  /** The effect's name, eg. `item-fall`. */
  effectEnd: string;
  /** CSS selector: only fire for these elements. Item effects only. Defaults to any element. */
  target?: string;
}

/** An expression turning from false to true, or staying true for a while after that. */
export interface GameWhenTrigger {
  /** Fires on each change from false to true, after any state or game change. */
  when: GameExpressionSource;
  /**
   * Fires once the expression has stayed true this many milliseconds after changing to true, rather than straight
   * away. Turning false, or the scene being hidden, starts it again.
   *
   * @minimum 0
   */
  forMs?: number;
}

/** Repeatedly, while the scene is shown. */
export interface GameEveryTrigger {
  /** Milliseconds between firings: a number, or an expression re-evaluated each time. */
  every: number | GameExpressionSource;
}

/** Once, some time after the scene is shown. */
export interface GameAfterTrigger {
  /** Milliseconds after the scene is shown: a number, or an expression. */
  after: number | GameExpressionSource;
}

/** When the scene is shown. */
export interface GameStartTrigger {
  /** Always true. */
  start: true;
}

/** A named action starting, in any shown scene, once any `delayMs` of its own is over. */
export interface GameActionStartTrigger {
  /** The action's `name`. */
  actionStart: string;
}

/**
 * A named action ending, in any shown scene: see each action for when it ends. Not when its scene closes or resets
 * first. `event` is the one the action ran with, except that a spawn's end gives the copy, and an effect's end the
 * element it ended on.
 */
export interface GameActionEndTrigger {
  /** The action's `name`. */
  actionEnd: string;
  /** CSS selector: only fire if the element the action ended with matches, eg. a spawned copy. Defaults to any. */
  target?: string;
}

/** An event raised by a `raise` action, in any shown scene. */
export interface GameRaisedTrigger {
  /** The event's name. */
  raised: string;
}

/** An area of a 2.5D scene, side by side; a side left out is unbounded. See floor values in `docs/special-effects.md`. */
export interface GameFloorBounds {
  /** The least x (across). */
  left?: GameFloorValue;
  /** The most x. */
  right?: GameFloorValue;
  /** The least y (furthest back). */
  rear?: GameFloorValue;
  /** The most y (nearest the front). */
  front?: GameFloorValue;
  /** The most height (`data-floor-height`). */
  top?: GameFloorValue;
  /** The least height. */
  bottom?: GameFloorValue;
}

/**
 * A 2.5D item going outside an area: fires once for each element, the first frame it is outside, with `event` as that
 * element. Each axis is measured on the element, or on its first floor item with a value on that axis.
 */
export interface GameOutOfBoundsTrigger {
  /** The area. */
  outOfBounds: GameFloorBounds;
  /** CSS selector for the elements to watch, eg. `.slide`. */
  target: string;
}

/** A manual trigger of the scene being fired from the HUD menu. */
export interface GameManualTrigger {
  /** The `id` of one of the scene's `manualTriggers`. */
  manual: string;
}

/** The body-part groups whose `-enter`/`-exit` interactions a manual trigger can override. */
export type GamePresenceGroup = "near" | "hand" | "foot" | "head" | "body" | "any";

/** A presence condition, eg. a player near `#door`: on between its `-enter` and `-exit` interactions. */
export interface GamePresenceCondition {
  /** The interactions' group: `near` stands for `near-enter` and `near-exit`. */
  interact: GamePresenceGroup;
  /** The CSS selector the rules name as their `target`, eg. `#door`. */
  target: string;
}

/**
 * A trigger the games master fires from the HUD menu. One with `overrides` can also force those conditions on or off
 * whatever the camera detects; one without is only fired, by rules with `on: { manual: id }`.
 */
export interface GameManualTriggerData {
  /** Unique in the scene: rules name it as `on: { manual: id }`. */
  id: string;
  /** Shown in the menu, eg. "Play NPC video". */
  name: string;
  /** Sorts the trigger in the menu: lowest first, above those without one. */
  order?: number;
  /** Presence conditions the menu can force on or off. Each must be one that a rule in the scene listens for. */
  overrides?: GamePresenceCondition[];
}

/** What makes a rule fire. */
export type GameTrigger =
  | GameInteractTrigger
  | GameAnimationEndTrigger
  | GameTransitionEndTrigger
  | GameEffectEndTrigger
  | GameWhenTrigger
  | GameEveryTrigger
  | GameAfterTrigger
  | GameStartTrigger
  | GameActionStartTrigger
  | GameActionEndTrigger
  | GameRaisedTrigger
  | GameOutOfBoundsTrigger
  | GameVideoPassesTrigger
  | GameQrTrigger
  | GameManualTrigger;
