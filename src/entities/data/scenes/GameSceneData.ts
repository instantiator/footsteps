import type { GameSceneAvatarData } from "./GameAvatarData";
import type { GameSpectatorsData } from "./GameSpectatorsData";
import type { GameTransitionData } from "./GameTransitionData";
import type { GameRewardData } from "../GameData";
import type { GameStageId } from "../GameStageData";
import type { GameSceneDialogComponentData } from "./GameSceneDialogComponentData";
import type { GameEffect, GamePlayerChoice } from "./GameEffectData";
import type { GameSceneScrollComponentData } from "./GameSceneScrollComponentData";
import type { GameSceneTemplateComponentData } from "./GameSceneTemplateComponentData";

/** What an overview scene is for: the title screen, the stage selection, or the game-complete screen. */
export type GameOverviewScenePurpose = "game-overview-title" | "game-overview-stages" | "game-overview-complete";

/** What a challenge scene is for: its title, while in progress, or once completed. */
export type GameChallengeScenePurpose = "challenge-title" | "challenge-in-progress" | "challenge-completed";

/** What a stage scene is for: `shared` scenes sit behind all the stage's challenges. */
export type GameStageScenePurpose = "shared";

/** How a scene is rendered: from Handlebars `template`s, as a paged `dialog` on the game's image, or as a `scroll` (a dialog on the app's old paper). */
export type GameSceneComponentType = "template" | "dialog" | "scroll";

/** Any scene purpose, at overview, stage or challenge level. */
export type GameScenePurpose = GameOverviewScenePurpose | GameChallengeScenePurpose | GameStageScenePurpose;

/** The rendering definition of a scene, discriminated by `type`. */
export type GameSceneComponentData =
  GameSceneTemplateComponentData | GameSceneDialogComponentData | GameSceneScrollComponentData;

/**
 * Every way a player can interact with an element in a scene. `<part>-enter` fires when a body part comes over the
 * element, and `<part>-exit` when it leaves again. Jumps fire as the player lands: `jump` when they took off from and landed on the element, `jump-from` when
 * they took off from it, and `jump-onto` when they landed on it. `near-enter` fires as a player comes within a distance
 * of the element, and `near-exit` as they leave it.
 */
export const GAME_INTERACTIONS = [
  "click",
  "mouse-enter",
  "mouse-exit",
  "hand-enter",
  "foot-enter",
  "head-enter",
  "body-enter",
  "any-enter",
  "hand-exit",
  "foot-exit",
  "head-exit",
  "body-exit",
  "any-exit",
  "jump",
  "jump-from",
  "jump-onto",
  "near-enter",
  "near-exit",
] as const;

/** A way a player can interact with an element in a scene; see {@link GAME_INTERACTIONS}. */
export type GameInteraction = (typeof GAME_INTERACTIONS)[number];

/** The interactions made with a mouse or other pointer, rather than through the camera. */
export const POINTER_INTERACTIONS = ["click", "mouse-enter", "mouse-exit"] as const;

/** An interaction made with a mouse or other pointer. */
export type PointerInteraction = (typeof POINTER_INTERACTIONS)[number];

/** The fraction of a body part that must be inside an element when a rule doesn't name a threshold. */
export const DEFAULT_INTERACTION_THRESHOLD = 1;

/**
 * How a scene is laid out. `2D`: a full-screen background, the players, and a foreground. `2.5D`: as `2D`, but fitted
 * to the floor the player calibrated: the camera is cropped to the floor, and the view takes the crop's shape, so
 * players' feet stay in view all over the floor. Items with `data-floor-y` are placed and scaled on the floor, and the
 * challenge foreground's sort among the players by depth.
 */
export type GameSceneMode = "2D" | "2.5D";

/** Fields common to every scene. */
export interface GameSceneBase {
  /** When this scene is shown. */
  purpose: GameScenePurpose;
  /** How this scene is rendered. */
  component: GameSceneComponentData;
  /** How this scene is laid out, over broader scenes' setting. */
  scene?: GameSceneMode;
  /** What stands in for the player in this scene, over broader scenes' settings. */
  avatar?: GameSceneAvatarData;
  /** How spectators are shown in this scene, over broader scenes' settings. */
  spectators?: GameSpectatorsData;
  /** How the game moves to this scene, over broader settings. */
  transition?: GameTransitionData;
  /**
   * Shown in this scene's place first, to help the player get ready for it, until one of its rules finishes it: the
   * scene itself, or the name of one of the game's `resetScenes`.
   */
  resetScene?: GameResetScene | GameResetSceneName;
  /** Resources (names in the game's `resources`) that must be downloaded before this scene shows. */
  requiredResources?: string[];
  /** Resources this scene uses, downloaded in the background from when the game is chosen. */
  cachedResources?: string[];
}

/** The name of a reset scene in the game's `resetScenes`, which many scenes may share. */
export type GameResetSceneName = string;

/** A scene that helps the player get ready for its parent scene, eg. "Return to the start". */
export interface GameResetScene {
  /** How this scene is rendered, and the rules that finish it (`finishReset`). */
  component: GameSceneComponentData;
  /** How it is laid out, over its parent's setting. */
  scene?: GameSceneMode;
  /** What stands in for the player while it shows, over its parent's settings. */
  avatar?: GameSceneAvatarData;
  /** How spectators are shown while it shows, over its parent's settings. */
  spectators?: GameSpectatorsData;
  /** How the game moves to it, over its parent's setting. */
  transition?: GameTransitionData;
  /**
   * When it shows: before its parent is first shown since the game loaded (the default), or before every showing.
   * It always shows again when its parent's challenge is reset. A nested reset scene shows with this one.
   */
  showOn?: "first-show" | "every-show";
  /** A reset scene for this reset scene, shown before it. */
  resetScene?: GameResetScene;
  /** Resources that must be downloaded before it shows, as its parent's `requiredResources`. */
  requiredResources?: string[];
  /** Resources it uses, downloaded in the background, as its parent's `cachedResources`. */
  cachedResources?: string[];
}

/** Fields common to every scene component. */
export interface GameSceneComponentBase {
  /** Which kind of component this is. */
  type: GameSceneComponentType;
  /** Extra values for this scene, passed through to its templates as `data` (and `componentData`). */
  data: Record<string, unknown>;
  /** The scene's state when it is first shown, and after a reset. Templates and rules see it as `state`. */
  initialState?: Record<string, unknown>;
  /** Whether state returns to `initialState` each time the scene is shown. Defaults to false. */
  resetStateOnShow?: boolean;
  /** Whether players stay removed when this scene resets. Moving to another scene restores them anyway. Defaults to false. */
  keepRemovedPlayers?: boolean;
  /** What happens in response to events, in order. */
  rules?: GameRule[];
}

/**
 * An expression, eg. `state.score + 1` or `if state.on then 2 else 1`, over `state`, `data`, `game` and `event`.
 * See docs/filtrex.md for the syntax.
 */
export type GameExpressionSource = string;

/** One behaviour: when the trigger fires and the condition holds, apply the actions in order. */
export interface GameRule {
  /** What makes the rule fire. */
  on: GameTrigger;
  /** The rule is skipped when this expression is false. */
  if?: GameExpressionSource;
  /** What the rule does, in order. */
  do: GameAction[];
}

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

/**
 * A video passing a point as it plays: its position goes from before `passes` to at or after it, by playing or
 * jumping forward (unless a `seek` skips its passes). Checked every frame, so a point can't be missed.
 */
export interface GameVideoPassesTrigger {
  /** CSS selector for the video, eg. `#intro`. */
  video: string;
  /**
   * The point, in seconds from the video's start.
   *
   * @minimum 0
   */
  passes: number;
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
  | GameVideoPassesTrigger;

/** A time in milliseconds: a number, or an expression worked out when it is needed. */
export type GameTime = number | GameExpressionSource;

/** What every action can have. */
export interface GameActionBase {
  /**
   * Milliseconds to wait before it happens, or an expression worked out when its rule fires. Defaults to 0. Later
   * actions in a plain `do` list don't wait for it.
   */
  delayMs?: GameTime;
  /** A name, so rules can follow the action starting (`actionStart`) and ending (`actionEnd`). */
  name?: string;
}

/** Sets state keys to the values of expressions, all evaluated against the state before the action. */
export interface GameSetAction extends GameActionBase {
  /** State key to expression. */
  set: Record<string, GameExpressionSource>;
}

/** Returns the scene's state to `initialState`. */
export interface GameResetStateAction extends GameActionBase {
  /** Always true. */
  resetState: true;
}

/** Marks this scene's challenge as solved. Challenge scenes only. */
export interface GameCompleteChallengeAction extends GameActionBase {
  /** Always true. */
  completeChallenge: true;
}

/** Submits an answer to this scene's challenge, checked as a typed answer is. Challenge scenes only. */
export interface GameAnswerAction extends GameActionBase {
  /** Expression giving the answer. */
  answer: GameExpressionSource;
}

/** Clears this scene's challenge, and the state of its scenes. Challenge scenes only. */
export interface GameResetChallengeAction extends GameActionBase {
  /** Always true. */
  resetChallenge: true;
}

/** Plays one of the game's sound resources. It doesn't hold up the rule: the rule's other actions carry on. */
export interface GameSoundAction extends GameActionBase {
  /** The resource's name, a key of the game's `resources`. */
  sound: string;
}

/**
 * Shows a celebration, as the game does for a completed stage; not shown to players who prefer reduced motion. It
 * doesn't hold up the rule, and plays alongside any other sounds and rewards.
 */
export interface GameRewardAction extends GameActionBase {
  /** The celebration. */
  reward: GameRewardData;
  /** CSS selector: each burst starts from the centre of a matching element. Defaults to the middle of the game. */
  target?: string;
  /** The players each burst starts from the centre of the body of, instead of `target`. */
  players?: GamePlayerChoice;
}

/** Something a rule plays or shows, rather than changing the game. */
export type GameFeedbackAction = GameSoundAction | GameRewardAction;

/** Finishes this reset scene, revealing the scene it is shown for. Reset scenes only. */
export interface GameFinishResetAction extends GameActionBase {
  /** Always true. */
  finishReset: true;
}

/** Opens a stage, unless it is locked or completed. */
export interface GameEnterStageAction extends GameActionBase {
  /** The stage's id. */
  enterStage: GameStageId;
}

/**
 * Runs actions one after another: each starts when the one before it has ended, and the series ends with the last.
 * A `delayMs` inside waits from when that action's turn comes. If its scene closes or resets, the rest are dropped.
 */
export interface GameSeriesAction extends GameActionBase {
  /** The actions, in order. */
  series: GameAction[];
}

/** Runs actions together, as a plain `do` list does; the group ends when the last of them has ended. */
export interface GameParallelAction extends GameActionBase {
  /** The actions. */
  parallel: GameAction[];
}

/**
 * Adds a copy of a `<template>`'s content (its first element) to an element of the scene, so any number can be on
 * screen at once. The copy gets an `id` (`<template id>-<n>`) unless its markup gives one, and is found by selector
 * like any other element. Copies go when their scene closes or resets, and aren't saved. Ends once the copy is in
 * place, with the copy as `event` for `actionEnd`. At most 100 copies can be in a scene at once.
 */
export interface GameSpawnAction extends GameActionBase {
  /** CSS selector for the `<template>`. */
  spawn: string;
  /** CSS selector for the element the copy goes in, at its end; `"event"` for the element the rule fired for. */
  into: string;
}

/** Removes spawned copies; elements that weren't spawned stay. Ends at once. */
export interface GameDespawnAction extends GameActionBase {
  /** CSS selector for the copies; `"event"` for the element the rule fired for. */
  despawn: string;
}

/** Raises a named event, which `raised` rules in every shown scene hear. Ends at once. */
export interface GameRaiseAction extends GameActionBase {
  /** The event's name. */
  raise: string;
}

/**
 * Plays the videos matching a selector, from a point if given, otherwise from where they are. It ends when they reach
 * their end, so a `series` waits for them (or at once, if they can't play). See docs/videos.md.
 */
export interface GamePlayAction extends GameActionBase {
  /** CSS selector for the videos, eg. `#intro`. */
  play: string;
  /**
   * Where to play from, in seconds; where they are if left out.
   *
   * @minimum 0
   */
  from?: number;
}

/** Pauses the videos matching a selector. Ends at once. */
export interface GamePauseAction extends GameActionBase {
  /** CSS selector for the videos. */
  pause: string;
}

/** Plays paused videos on from where they are. Ends when they reach their end, as `play` does. */
export interface GameResumeAction extends GameActionBase {
  /** CSS selector for the videos. */
  resume: string;
}

/** Moves the videos matching a selector to a point, playing or not. Ends at once. */
export interface GameSeekAction extends GameActionBase {
  /** CSS selector for the videos. */
  seek: string;
  /**
   * The point, in seconds from the start.
   *
   * @minimum 0
   */
  to: number;
  /** Whether points jumped over don't fire `passes` rules. Defaults to false: jumping forward passes them. */
  skipPasses?: boolean;
}

/** Downloads a resource into the game's cache, so a later scene has it at once. Ends when it is in (or fails). */
export interface GameLoadAction extends GameActionBase {
  /** The resource's name, a key of the game's `resources`. */
  load: string;
}

/** Lets go of a resource the cache holds in memory; one kept on disk stays there. Ends at once. */
export interface GameUnloadAction extends GameActionBase {
  /** The resource's name. */
  unload: string;
}

/** Something a rule does to a video. */
export type GameVideoAction = GamePlayAction | GamePauseAction | GameResumeAction | GameSeekAction;

/** Something a rule does to the game's resource cache. */
export type GameResourceAction = GameLoadAction | GameUnloadAction;

/** Something a rule does to a video or the resource cache, which the game carries out on screen. */
export type GameMediaAction = GameVideoAction | GameResourceAction;

/** Something a rule does. */
export type GameAction =
  | GameSetAction
  | GameResetStateAction
  | GameCompleteChallengeAction
  | GameAnswerAction
  | GameResetChallengeAction
  | GameEnterStageAction
  | GameRaiseAction
  | GameSeriesAction
  | GameParallelAction
  | GameSpawnAction
  | GameDespawnAction
  | GameFinishResetAction
  | GameSoundAction
  | GameRewardAction
  | GameVideoAction
  | GameResourceAction
  | GameEffect;

/** A scene shown when no stage is active. */
export interface GameOverviewScene extends GameSceneBase {
  purpose: GameOverviewScenePurpose;
}

/** A scene shared by all challenges in a stage. */
export interface GameStageScene extends GameSceneBase {
  purpose: GameStageScenePurpose;
}

/** A scene for one stage of a challenge's lifecycle. */
export interface GameChallengeScene extends GameSceneBase {
  purpose: GameChallengeScenePurpose;
}
