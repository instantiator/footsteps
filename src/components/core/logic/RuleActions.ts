import _ from "lodash";
import type { GameId } from "../../../entities/data/GameData";
import { DEFAULT_FLOOR_SIZE, floorScale, type FloorScale } from "../../camera/FloorSize";
import type { GameEffect, GameItemSlideEffect, ResolvedEffect } from "../../../entities/data/scenes/GameEffectData";
import { withExpressionsWorkedOut } from "../layout/FloorValues";
import type {
  GameAction,
  GameDespawnAction,
  GameFeedbackAction,
  GameFinishResetAction,
  GameParallelAction,
  GameRaiseAction,
  GameSeriesAction,
  GameSpawnAction,
  GameTime,
} from "../../../entities/data/scenes/GameSceneData";
import type { GameClueAction, GameDismissClueAction } from "../../../entities/data/scenes/GameClueData";
import type { GameMediaAction } from "../../../entities/data/scenes/GameVideoData";
import { toGameSnapshot } from "../../../entities/state/GameSnapshot";
import type {
  DelayedAction,
  GameState,
  QueuedEffect,
  QueuedVisualEffect,
  SceneScope,
} from "../../../entities/state/GameState";
import { isDefined } from "../../../util/ObjectUtils";
import { enterStage } from "./GameClickUtils";
import { findChallengeState } from "./GameDataUtils";
import {
  compileGameExpression,
  evaluateGameExpression,
  type ExpressionContext,
  type GameExpression,
} from "./GameExpressionUtils";
import { completeChallenge, resetChallenge, sceneRun, startSceneRuns, validateAnswer } from "./GameStateUtils";
import { getSceneState, type ShownScene } from "./RenderDataUtils";
import { applyWeatherAction, isWeatherAction, type WeatherAction } from "./WeatherActions";

/** Every expression in a game's rules, compiled once when the game loads, by source text. */
export type GameExpressions = ReadonlyMap<string, GameExpression>;

/** What rules need besides the game state: the game's id (for the snapshot) and its compiled expressions. */
export interface RuleEnvironment {
  /** The game's id in the repository. */
  gameId: GameId;
  /** The game's compiled expressions, by source. */
  expressions: GameExpressions;
  /** Person-scale sizes for expressions' `scale`; the default floor's unless given. */
  scale?: FloorScale;
  /** Whether rules that fire are logged in the session, for a debug recording; off unless recording. */
  logRules?: boolean;
}

/** The element an element trigger matched, as expressions see it in `event`. */
export type RuleEvent = ExpressionContext["event"];

/** The `event` for triggers that don't concern an element. */
export const NO_EVENT: RuleEvent = { id: "", interaction: "", player: 0 };

/** One rule firing: the environment, the scene it belongs to, and the event it fired with. */
export interface RuleRun {
  /** The game's id and compiled expressions. */
  env: RuleEnvironment;
  /** The scene whose rule it is. */
  scene: ShownScene;
  /** What expressions see as `event`. */
  event: RuleEvent;
}

/** The person-scale sizes of the default floor, for rules given none. */
const DEFAULT_SCALE = floorScale(DEFAULT_FLOOR_SIZE);

/** The target that means the element the rule fired for, by its `event.id`. */
export const EVENT_TARGET = "event";

/** Evaluates an expression source for a scene, compiling it if it wasn't compiled at load (eg. in tests). */
export const evaluate = ({ env, scene, event }: RuleRun, state: GameState, source: string, where: string): unknown => {
  const context: ExpressionContext = {
    state: getSceneState(state, scene.scope, scene.component),
    data: scene.component.data,
    game: toGameSnapshot(env.gameId, state),
    scale: env.scale ?? DEFAULT_SCALE,
    event,
  };
  return evaluateGameExpression(env.expressions.get(source) ?? compileGameExpression(source, where), context, where);
};

/**
 * A time worked out now: a number, or an expression over the rule's scene.
 * @returns milliseconds, or undefined (after logging, naming `where`) if it isn't a finite number of at least 0
 */
export const timeOf = (run: RuleRun, state: GameState, value: GameTime, where: string): number | undefined => {
  const ms = typeof value === "string" ? evaluate(run, state, value, where) : value;
  if (typeof ms === "number" && Number.isFinite(ms) && ms >= 0) return ms;
  console.error(`${where}: a duration must be a number of milliseconds, not ${String(ms)}`);
  return undefined;
};

/**
 * A target with {@link EVENT_TARGET} made into a selector for the element the rule fired for.
 * @param where where the target is, eg. `… .do[0].target`
 * @returns the target, or undefined (after logging, naming `where`) if it means the event's element and there is none
 */
export const resolveEventTarget = <T extends string | undefined>(
  target: T,
  event: RuleEvent,
  where: string,
): T | string | undefined => {
  if (target !== EVENT_TARGET) return target;
  if (event.id !== "") return `[id="${event.id.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"]`;
  console.error(`${where}: "event" needs an element with an id to have fired the rule`);
  return undefined;
};

/** The keys whose values are the selectors of the videos or caricatures a media action acts on. */
export const MEDIA_SELECTOR_KEYS: readonly string[] = [
  "play",
  "pause",
  "resume",
  "seek",
  "speak",
  "stopSpeaking",
  "pauseSpeaking",
  "resumeSpeaking",
];

/** The keys that tell media actions apart. */
const MEDIA_ACTION_KEYS = [...MEDIA_SELECTOR_KEYS, "load", "unload"];

/**
 * A video or caricature action with `"event"` made into a selector for the element its rule fired for; undefined (after logging)
 * if it can't be. Other media actions are as they are.
 */
export const withEventVideo = (run: RuleRun, action: GameMediaAction, where: string): GameMediaAction | undefined => {
  const [key, selector] = Object.entries(action).find(([name]) => MEDIA_SELECTOR_KEYS.includes(name)) ?? [];
  if (key === undefined || selector !== EVENT_TARGET) return action;
  const resolved = resolveEventTarget(selector, run.event, `${where}.${key}`);
  return isDefined(resolved) ? { ...action, [key]: resolved } : undefined;
};

/** An effect with its target worked out for the rule's event; undefined (after logging) if it can't be. */
const withEventTarget = (run: RuleRun, effect: ResolvedEffect, where: string): ResolvedEffect | undefined => {
  if (!("target" in effect) || effect.target !== EVENT_TARGET) return effect;
  const target = resolveEventTarget(effect.target, run.event, `${where}.target`);
  return isDefined(target) ? { ...effect, target } : undefined;
};

/** A slide with the expressions of where it goes worked out now; undefined (after logging) if one can't be. */
const withPlaceWorkedOut = (
  run: RuleRun,
  state: GameState,
  slide: GameItemSlideEffect,
  where: string,
): GameItemSlideEffect | undefined => {
  const axes = Object.entries(slide.to).map(([axis, value]) => {
    const at = `${where}.to.${axis}`;
    return [axis, withExpressionsWorkedOut(value, (source) => evaluate(run, state, source, at), at)];
  });
  return axes.every(([, value]) => isDefined(value)) ? { ...slide, to: Object.fromEntries(axes) } : undefined;
};

/** An effect with its times and target worked out now; undefined (after logging) if one can't be. */
const resolveEffect = (
  run: RuleRun,
  state: GameState,
  effect: GameEffect,
  where: string,
): ResolvedEffect | undefined => {
  const { durationMs, cycleMs } = { durationMs: undefined, cycleMs: undefined, ...effect };
  const duration =
    durationMs === undefined || durationMs === "indefinite"
      ? durationMs
      : timeOf(run, state, durationMs, `${where}.durationMs`);
  const cycle = cycleMs === undefined ? undefined : timeOf(run, state, cycleMs, `${where}.cycleMs`);
  if ((isDefined(durationMs) && !isDefined(duration)) || (isDefined(cycleMs) && !isDefined(cycle))) return undefined;
  const resolved = effect.effect === "item-slide" ? withPlaceWorkedOut(run, state, effect, where) : effect;
  return resolved && withEventTarget(run, { ...resolved, durationMs: duration, cycleMs: cycle }, where);
};

/** Sets the scene's state keys to their expressions' values, all worked out from the state before the action. */
const applySet = (run: RuleRun, state: GameState, values: Record<string, string>, where: string): GameState => {
  const updates = _.omitBy(
    _.mapValues(values, (source, key) => evaluate(run, state, source, `${where}.set.${key}`)),
    _.isUndefined,
  );
  const { scope, component } = run.scene;
  return {
    ...state,
    sceneStates: { ...state.sceneStates, [scope]: { ...getSceneState(state, scope, component), ...updates } },
  };
};

/** Submits an answer to the scene's challenge; a correct one completes it, as a typed answer does. */
export const applyAnswer = (
  state: GameState,
  { stageId, challengeId }: Pick<ShownScene, "stageId" | "challengeId">,
  answer: unknown,
): GameState => {
  const challengeState = findChallengeState(state, stageId!, challengeId!);
  if (challengeState.succeeded || validateAnswer(challengeState.challenge, String(answer)) !== true) return state;
  return completeChallenge(state, stageId!, challengeId!);
};

/**
 * Adds a sound or reward to those waiting for the game to play them, after its delay.
 * @param timing its delay, and the running action that ends when it has played, if any
 */
export const queueEffect = (
  { scene, event }: { scene: Pick<ShownScene, "scope">; event: RuleEvent },
  state: GameState,
  effect: GameFeedbackAction,
  { delayMs, actionId }: Pick<QueuedEffect, "delayMs" | "actionId">,
): GameState => {
  const { effects, nextEffectId } = state.session;
  const queued = { id: nextEffectId, effect, delayMs, scope: scene.scope, event, actionId };
  return { ...state, session: { ...state.session, effects: [...effects, queued], nextEffectId: nextEffectId + 1 } };
};

/** Marks a reset scene finished, revealing what it was shown for. */
export const finishReset = (state: GameState, scope: SceneScope): GameState =>
  state.session.finishedResets.includes(scope)
    ? state
    : { ...state, session: { ...state.session, finishedResets: [...state.session.finishedResets, scope] } };

/**
 * Adds an effect, with its times and target worked out now, to those waiting for the game to play them.
 * @param at where the action is in the rules, and the running action that ends with it, if any
 * @returns undefined (after logging) if it can't be worked out
 */
export const queueVisualEffect = (
  run: RuleRun,
  state: GameState,
  effect: GameEffect,
  { where, actionId }: Pick<QueuedVisualEffect, "where" | "actionId">,
): GameState | undefined => {
  const resolved = resolveEffect(run, state, effect, where);
  return isDefined(resolved) ? queueOnScreen(run, state, resolved, { where, actionId }) : undefined;
};

/** A spawn or despawn with `"event"` worked out; undefined (after logging) if it can't be. */
const resolveSpawn = (
  run: RuleRun,
  action: GameSpawnAction | GameDespawnAction,
  where: string,
): GameSpawnAction | GameDespawnAction | undefined => {
  if ("spawn" in action) {
    const into = resolveEventTarget(action.into, run.event, `${where}.into`);
    return isDefined(into) ? { ...action, into } : undefined;
  }
  const despawn = resolveEventTarget(action.despawn, run.event, `${where}.despawn`);
  return isDefined(despawn) ? { ...action, despawn } : undefined;
};

/**
 * Adds a spawn or despawn to what waits for the game to play on screen, after effects queued before it.
 * @returns undefined (after logging) if its `"event"` can't be worked out
 */
export const queueSpawn = (
  run: RuleRun,
  state: GameState,
  action: GameSpawnAction | GameDespawnAction,
  at: Pick<QueuedVisualEffect, "where" | "actionId">,
): GameState | undefined => {
  const resolved = resolveSpawn(run, action, at.where);
  return isDefined(resolved) ? queueOnScreen(run, state, resolved, at) : undefined;
};

/** Adds something (an effect, a spawn, or a video or resource action) to what waits for the game to play on screen. */
export const queueOnScreen = (
  { scene, event }: RuleRun,
  state: GameState,
  effect: QueuedVisualEffect["effect"],
  { where, actionId }: Pick<QueuedVisualEffect, "where" | "actionId">,
): GameState => {
  const { visualEffects, nextEffectId } = state.session;
  const queued = {
    id: nextEffectId,
    scope: scene.scope,
    run: sceneRun(state, scene.scope),
    effect,
    event,
    where,
    actionId,
  };
  return {
    ...state,
    session: { ...state.session, visualEffects: [...visualEffects, queued], nextEffectId: nextEffectId + 1 },
  };
};

/** Puts an action off, for the game to run after its delay. */
export const delayAction = (
  { scene, event }: RuleRun,
  state: GameState,
  waiting: Pick<DelayedAction, "action" | "where" | "delayMs" | "actionId">,
): GameState => {
  const { delayedActions, nextEffectId } = state.session;
  const delayed = { id: nextEffectId, scope: scene.scope, run: sceneRun(state, scene.scope), event, ...waiting };
  return {
    ...state,
    session: { ...state.session, delayedActions: [...delayedActions, delayed], nextEffectId: nextEffectId + 1 },
  };
};

/** Whether an action is one the game carries out on a video, a caricature or the resource cache. */
export const isMediaAction = (action: GameAction): action is GameMediaAction =>
  MEDIA_ACTION_KEYS.some((key) => key in action);

/** Whether an action plays, stops or shows something the game queues for itself: a sound or a reward. */
export const isFeedback = (action: GameAction): action is GameFeedbackAction =>
  "sound" in action || "stopSound" in action || "reward" in action;

/** A series or parallel group of actions. */
export type GameGroupAction = GameSeriesAction | GameParallelAction;

/** Whether an action is a group of others. */
export const isGroup = (action: GameAction): action is GameGroupAction => "series" in action || "parallel" in action;

/**
 * The actions {@link applyAction} applies at once: all but sounds, rewards, effects, spawns, raised events, groups,
 * and video, caricature and resource actions.
 */
export type ImmediateAction = Exclude<
  GameAction,
  | GameFeedbackAction
  | GameEffect
  | GameSpawnAction
  | GameDespawnAction
  | GameRaiseAction
  | GameGroupAction
  | GameMediaAction
  | GameClueAction
  | GameDismissClueAction
>;

/** Applies one action that happens at once, to the game or (for finishing a reset scene) to the session. */
export const applyAction = (run: RuleRun, state: GameState, action: ImmediateAction, where: string): GameState => {
  if ("finishReset" in action) return finishReset(state, run.scene.scope);
  if (isWeatherAction(action)) return applyWeather(run, state, action, where);
  return applyGameAction(run, state, action, where);
};

/** Applies one action to the game. Challenge actions are only on challenge scenes, as checked when the game loads. */
const applyGameAction = (
  run: RuleRun,
  state: GameState,
  action: Exclude<ImmediateAction, GameFinishResetAction | WeatherAction>,
  where: string,
): GameState => {
  const { scope, stageId, challengeId } = run.scene;
  if ("set" in action) return applySet(run, state, action.set, where);
  if ("resetState" in action) {
    return startSceneRuns({ ...state, sceneStates: _.omit(state.sceneStates, scope) }, [scope]);
  }
  if ("answer" in action) return applyAnswer(state, run.scene, evaluate(run, state, action.answer, `${where}.answer`));
  if ("completeChallenge" in action) {
    const done = findChallengeState(state, stageId!, challengeId!).succeeded;
    return done ? state : completeChallenge(state, stageId!, challengeId!);
  }
  if ("resetChallenge" in action) return resetChallenge(state, stageId!, challengeId!);
  if ("qrScanning" in action) {
    const qrScanning = { ...state.session.qrScanning, [scope]: { run: sceneRun(state, scope), on: action.qrScanning } };
    return { ...state, session: { ...state.session, qrScanning } };
  }
  return enterStage(state, action.enterStage) ?? state;
};

/** Records a weather action in the session, working out a started weather's intensity now. */
const applyWeather = (run: RuleRun, state: GameState, action: WeatherAction, where: string): GameState => {
  if (!("startWeather" in action)) return applyWeatherAction(state, run.scene.scope, action);
  const { intensity } = action.startWeather;
  const level =
    typeof intensity === "string" ? evaluate(run, state, intensity, `${where}.startWeather.intensity`) : intensity;
  if (typeof level === "number" && !Number.isNaN(level)) {
    return applyWeatherAction(state, run.scene.scope, action, _.clamp(level, 0, 1));
  }
  console.error(`${where}.startWeather.intensity: must be a number from 0 to 1, not ${String(level)}`);
  return state;
};
