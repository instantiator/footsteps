import type { GameSceneAvatarData } from "./GameAvatarData";
import type { GameClueAction, GameDismissClueAction } from "./GameClueData";
import type { GameSpectatorsData } from "./GameSpectatorsData";
import type { GameTransitionData } from "./GameTransitionData";
import type { GameManualTriggerData, GameTrigger } from "./GameTriggerData";
import type { GameMediaAction } from "./GameVideoData";
import type { GameQrData, GameQrScanningAction } from "./GameQrData";
import type {
  GameClearWeatherAction,
  GameStartWeatherAction,
  GameStopWeatherAction,
  GameWeatherData,
} from "./GameWeatherData";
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
 * How a scene is laid out. `2D`: a full-screen background, the players among the scene's content, and an overlay in
 * front. `2.5D`: as `2D`, but fitted to the floor the player calibrated: the camera is cropped to the floor, and the
 * view takes the crop's shape, so players' feet stay in view all over the floor. Items with `data-floor-y` in any
 * scene's `interactionTemplate` are placed and scaled on the floor, and sort among the players by depth.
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
  /** Whether and how this scene reads QR codes held up to the camera. Settings other than `enabled` add to broader scenes'. */
  qr?: GameQrData;
  /** Weather in this scene, from the start: one entry per type, the narrowest scene's over broader scenes'. */
  weather?: GameWeatherData[];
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
export interface GameResetScene extends Pick<GameSceneBase, "transition" | "requiredResources" | "cachedResources"> {
  /** How this scene is rendered, and the rules that finish it (`finishReset`). */
  component: GameSceneComponentData;
  /** How it is laid out, over its parent's setting. */
  scene?: GameSceneMode;
  /** What stands in for the player while it shows, over its parent's settings. */
  avatar?: GameSceneAvatarData;
  /** How spectators are shown while it shows, over its parent's settings. */
  spectators?: GameSpectatorsData;
  /**
   * When it shows: before its parent is first shown since the game loaded (the default), or before every showing.
   * It always shows again when its parent's challenge is reset. A nested reset scene shows with this one.
   */
  showOn?: "first-show" | "every-show";
  /** A reset scene for this reset scene, shown before it. */
  resetScene?: GameResetScene;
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
  /**
   * Whether the scene's state is kept in the player's saved progress, so it is restored when they come back. Most
   * scenes' state only matters while they play, so it isn't saved unless this is true. Defaults to false.
   */
  saveState?: boolean;
  /** Whether players stay removed when this scene resets. Moving to another scene restores them anyway. Defaults to false. */
  keepRemovedPlayers?: boolean;
  /** What happens in response to events, in order. */
  rules?: GameRule[];
  /** Triggers the games master can fire, or use to override presence conditions, from the HUD menu. */
  manualTriggers?: GameManualTriggerData[];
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
  /** Stops the sound when its scene closes. By default it plays to its end, so a fanfare outlasts its scene. */
  stopWithScene?: boolean;
  /** Seconds into the sound to start from; defaults to its beginning. */
  start?: number;
  /** Seconds into the sound to stop at, and end; defaults to its end. */
  stop?: number;
  /** Plays the whole sound over and over, until a `stopSound` or (with `stopWithScene`) its scene closing ends it. */
  loop?: boolean;
  /** Milliseconds over which it rises from silent to full volume as it starts. */
  fadeInMs?: number;
}

/** Stops the sounds rules are playing from one of the game's resources. Ends at once; each sound's own action ends too. */
export interface GameStopSoundAction extends GameActionBase {
  /** The resource's name, as a `sound` action gave it. */
  stopSound: string;
  /** Milliseconds over which each sound falls silent before it stops. Defaults to stopping at once. */
  fadeMs?: number;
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
export type GameFeedbackAction = GameSoundAction | GameStopSoundAction | GameRewardAction;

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

/** Something a rule does. */
export type GameAction =
  | GameSetAction
  | GameResetStateAction
  | GameCompleteChallengeAction
  | GameAnswerAction
  | GameResetChallengeAction
  | GameEnterStageAction
  | GameRaiseAction
  | GameQrScanningAction
  | GameStartWeatherAction
  | GameStopWeatherAction
  | GameClearWeatherAction
  | GameSeriesAction
  | GameParallelAction
  | GameSpawnAction
  | GameDespawnAction
  | GameFinishResetAction
  | GameSoundAction
  | GameStopSoundAction
  | GameRewardAction
  | GameClueAction
  | GameDismissClueAction
  | GameMediaAction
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
