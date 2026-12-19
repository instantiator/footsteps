import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type RefObject,
  type SetStateAction,
} from "react";
import type { SceneScope, GameState } from "../../entities/state/GameState";
import { useGameData } from "../../providers/GameDataHook";
import { useSceneVideos } from "./video/SceneVideosHook";
import { useGameState } from "../../providers/GameStateHook";
import { isDefined } from "../../util/ObjectUtils";
import { resolveTargets } from "./effects/EffectTargets";
import { useGameEffects } from "./effects/GameEffectsHook";
import type { PlayerEffects } from "./effects/PlayerEffects";
import { useDelayedActions, useWhenRules } from "./RuleWaitsHook";
import { leaveTitleScreen } from "./logic/GameClickUtils";
import { endAction, type EndedWith } from "./logic/ActionRuns";
import { EVENT_TARGET, type GameExpressions } from "./logic/RuleActions";
import type { GameId } from "../../entities/data/GameData";
import { targetsPlayers } from "./logic/GameEffectCompile";
import { sceneRun } from "./logic/GameStateUtils";
import {
  actionsWithin,
  fireRules,
  matchSceneEvent,
  NO_EVENT,
  ruleDelay,
  triggerInteractions,
  type RuleEnvironment,
  type RuleEvent,
} from "./logic/GameRuleUtils";
import { getShownScenes, overviewScope, type ShownScene } from "./logic/RenderDataUtils";
import { sceneRoots, matchTarget, whenTemplatesRendered, type SceneDomEvent } from "./logic/TemplateUtils";
import type { CameraRuleEvent, CameraRuleTarget } from "./layout/PlayerInteractionHook";
import type { CameraInteraction } from "../camera/PlayerMonitor";
import { PlayerRegistry } from "../camera/PlayerRegistry";
import { useForwardFiredRules, useLoggingRules } from "../../debug/RuleLog";
import type { PublishedPositions } from "../camera/PositionPublisher";
import { useQrCodes, type OnQrCodes, type QrRuleFiring } from "./QrRulesHook";
import { useFloorScale } from "./weather/WeatherLayers";
import {
  DEFAULT_INTERACTION_THRESHOLD,
  GAME_INTERACTIONS,
  POINTER_INTERACTIONS,
  type GameAction,
  type GameSpawnAction,
} from "../../entities/data/scenes/GameSceneData";
import type {
  GameInteractTrigger,
  GamePresenceCondition,
  GameTrigger,
} from "../../entities/data/scenes/GameTriggerData";
import { presenceOf } from "./logic/PresenceOverrides";
import { sceneConditions, useManualTriggers, type ManualTriggerControls } from "./ManualTriggersHook";

/** Whether an interaction comes from a mouse or pointer, so the camera ignores it. */
const isPointerInteraction = (interaction: string): boolean =>
  POINTER_INTERACTIONS.some((pointer) => pointer === interaction);

/** Warns about a spawn whose template isn't a `<template>` in the scene, or whose `into` matches nothing there. */
const warnUnmatchedSpawn = (roots: Element[], { spawn, into }: GameSpawnAction, at: string): void => {
  if (!roots.some((root) => root.querySelector(spawn) instanceof HTMLTemplateElement))
    console.warn(`${at}.spawn: "${spawn}" matches no <template> in the scene`);
  if (into !== EVENT_TARGET && !roots.some((root) => root.querySelector(into) !== null))
    console.warn(`${at}.into: "${into}" matches nothing in the scene`);
};

/** Warns about an action whose target matches nothing in the scene. Players and `"event"` are found as they play. */
const warnUnmatchedTarget = (scope: SceneScope, action: GameAction, at: string): void => {
  const target = "target" in action ? action.target : undefined;
  if (!isDefined(target) || target === EVENT_TARGET || targetsPlayers(target)) return;
  if (resolveTargets(scope, target, []).length === 0)
    console.warn(`${at}.target: "${target}" matches nothing in the scene`);
};

/**
 * Warns about rules whose selectors match nothing in the scene, as that is usually a typo. A scene that spawns has
 * elements that come and go, so only its spawns are checked.
 * ponytail: all or nothing for a spawning scene; check against its templates' markup if typos there go unseen.
 */
const warnUnmatchedSelectors = (scene: ShownScene): void => {
  const roots = sceneRoots(scene.scope);
  const rules = scene.component.rules ?? [];
  const actions = rules.flatMap((rule, ruleIndex) => actionsWithin(rule.do, `${scene.scope} › rules[${ruleIndex}].do`));
  const spawns = actions.flatMap(([action, at]) => ("spawn" in action ? [{ action, at }] : []));
  spawns.forEach(({ action, at }) => warnUnmatchedSpawn(roots, action, at));
  if (spawns.length > 0) return;
  rules.forEach((rule, ruleIndex) => {
    const selector = "target" in rule.on ? rule.on.target : undefined;
    if (isDefined(selector) && !roots.some((root) => root.querySelector(selector) !== null)) {
      console.warn(`${scene.scope} › rules[${ruleIndex}].on.target: "${selector}" matches nothing in the scene`);
    }
  });
  actions.forEach(([action, at]) => warnUnmatchedTarget(scene.scope, action, at));
};

/** Most times a scene may reset within {@link RESTART_WINDOW_MS}, before it counts as a loop and is stopped. */
const MAX_RESTARTS = 10;

/** The period {@link MAX_RESTARTS} applies to. */
const RESTART_WINDOW_MS = 1000;

/** Identifies the shown scenes and which run of each, so what depends on them can follow any change. */
const shownRunsKey = (state: GameState): string =>
  getShownScenes(state)
    .map(({ scope }) => `${scope}#${sceneRun(state, scope)}`)
    .join("\n");

/**
 * A rule's camera interactions, with the other half of each pair a manual trigger overrides on its target, so the
 * condition can be followed whichever half the rule fires on.
 */
const cameraInteractionsOf = (on: GameInteractTrigger, overridden: GamePresenceCondition[]): CameraInteraction[] => {
  const own = triggerInteractions(on);
  const groups = overridden
    .filter(({ interact, target }) => target === on.target && own.some((i) => presenceOf(i)?.group === interact))
    .map(({ interact }) => interact);
  const halves = GAME_INTERACTIONS.filter((i) => !own.includes(i) && groups.some((g) => g === presenceOf(i)?.group));
  return [...own, ...halves].filter((i): i is CameraInteraction => !isPointerInteraction(i));
};

/** The shown scenes' rules that camera interactions can fire. */
const getCameraRules = (state: GameState): CameraRuleTarget[] =>
  getShownScenes(state).flatMap(({ scope, component }) =>
    (component.rules ?? []).flatMap(({ on }, ruleIndex) => {
      if (!("interact" in on)) return [];
      const interactions = cameraInteractionsOf(on, sceneConditions(component));
      if (interactions.length === 0) return [];
      const threshold = on.threshold ?? DEFAULT_INTERACTION_THRESHOLD;
      return [
        {
          scope,
          run: sceneRun(state, scope),
          ruleIndex,
          selector: on.target,
          interactions,
          threshold,
          includeCovered: on.includeCovered === true,
          holdMs: on.holdMs ?? 0,
          within: on.within,
        },
      ];
    }),
  );

/** Fires chosen rules of one scene. */
type FireRules = (scope: SceneScope, pick: Parameters<typeof fireRules>[3]) => void;

/**
 * Starts a newly shown scene: fires its `start` rules, schedules its `every` and `after` rules, and checks its
 * selectors once its templates have rendered.
 * @param getState the latest state, for working out durations
 * @returns how to stop its timers
 */
const startScene = (
  scene: ShownScene,
  env: RuleEnvironment,
  getState: () => GameState,
  fire: FireRules,
): (() => void) => {
  const timers = new Set<ReturnType<typeof setTimeout>>();
  // `state` is what the wait's duration is worked out from: after a firing, the state that firing leads to, as
  // React won't have applied it yet
  const schedule = (ruleIndex: number, repeat: boolean, state: GameState) => {
    const ms = ruleDelay(env, state, scene, ruleIndex);
    if (!isDefined(ms)) return;
    const timer = setTimeout(() => {
      timers.delete(timer);
      const pick: Parameters<typeof fireRules>[3] = (_, index) => (index === ruleIndex ? NO_EVENT : undefined);
      fire(scene.scope, pick);
      if (repeat) schedule(ruleIndex, true, fireRules(env, getState(), scene.scope, pick));
    }, ms);
    timers.add(timer);
  };

  fire(scene.scope, (trigger) => ("start" in trigger ? NO_EVENT : undefined));
  (scene.component.rules ?? []).forEach(({ on }, ruleIndex) => {
    if ("every" in on || "after" in on) schedule(ruleIndex, "every" in on, getState());
  });
  const stopWaiting = whenTemplatesRendered(scene.scope, sceneRun(getState(), scene.scope), () =>
    warnUnmatchedSelectors(scene),
  );
  return () => {
    timers.forEach(clearTimeout);
    stopWaiting();
  };
};

/** A scene started by {@link useSceneLifecycles}. */
interface RunningScene {
  /** Which run of the scene it is. */
  run: number;
  /** Stops its timers. */
  stop: () => void;
}

/**
 * Whether a scene has reset so often lately that something must be resetting it each time it starts, which the
 * check on `start` rules when the game loads can't see (eg. a `start` rule sets a value that a `when` rule resets on).
 * @param restarts when each scene last reset, kept up to date here
 */
const isRestartLoop = (restarts: Map<SceneScope, number[]>, scope: SceneScope): boolean => {
  const now = Date.now();
  const recent = [...(restarts.get(scope) ?? []).filter((at) => now - at < RESTART_WINDOW_MS), now];
  restarts.set(scope, recent);
  if (recent.length <= MAX_RESTARTS) return false;
  console.error(`${scope}: stopped, as it reset more than ${MAX_RESTARTS} times in ${RESTART_WINDOW_MS} ms`);
  return true;
};

/**
 * Starts scenes as they are shown, and again as they reset, and stops those hidden. A scene that stays shown while
 * others change (eg. a stage's shared scene as its challenges move on) keeps its timers running.
 */
function useSceneLifecycles(
  env: RuleEnvironment,
  gameState: GameState,
  stateRef: RefObject<GameState>,
  fire: FireRules,
) {
  const runningRef = useRef(new Map<SceneScope, RunningScene>());
  const restartsRef = useRef(new Map<SceneScope, number[]>());
  const shownKey = shownRunsKey(gameState);

  useEffect(() => {
    const running = runningRef.current;
    const state = stateRef.current;
    const shown = new Map(getShownScenes(state).map((scene) => [scene.scope, scene]));
    for (const [scope, { run, stop }] of running) {
      if (shown.has(scope) && run === sceneRun(state, scope)) continue;
      stop();
      running.delete(scope);
      if (shown.has(scope) && isRestartLoop(restartsRef.current, scope)) shown.delete(scope);
    }
    for (const scene of shown.values()) {
      if (!running.has(scene.scope))
        running.set(scene.scope, {
          run: sceneRun(state, scene.scope),
          stop: startScene(scene, env, () => stateRef.current, fire),
        });
    }
  }, [shownKey, env, stateRef, fire]);

  useEffect(() => {
    const running = runningRef.current;
    return () => {
      running.forEach(({ stop }) => stop());
      running.clear();
    };
  }, []);
}

/** One rule of one scene. */
interface RuleAt {
  scope: SceneScope;
  ruleIndex: number;
}

/** A rule waiting for the mouse to stay over an element for its `holdMs`. */
interface MouseHold {
  scope: SceneScope;
  /** The scene and run it began in, as in {@link shownRunsKey}. */
  runKey: string;
  /** The element the mouse is over. */
  element: Element;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * Holds rules whose trigger has a `holdMs`: the mouse entering one of their elements starts a wait, and the rule fires
 * if it is still there when the wait is over. Leaving the element, or the scene being hidden or reset, cancels the
 * wait.
 */
function useMouseHolds(gameState: GameState, stateRef: RefObject<GameState>, fire: FireRules) {
  const holdsRef = useRef(new Set<MouseHold>());
  const shownKey = shownRunsKey(gameState);

  useEffect(() => {
    const shown = new Set(shownKey.split("\n"));
    for (const hold of holdsRef.current) {
      if (shown.has(hold.runKey)) continue;
      clearTimeout(hold.timer);
      holdsRef.current.delete(hold);
    }
  }, [shownKey]);

  useEffect(() => {
    const holds = holdsRef.current;
    return () => holds.forEach((hold) => clearTimeout(hold.timer));
  }, []);

  return useMemo(
    () => ({
      /**
       * Starts waiting, if the rule holds and the mouse has just entered its element.
       * @returns whether the rule is now waiting, rather than firing straight away
       */
      start: ({ scope, ruleIndex }: RuleAt, trigger: GameTrigger, event: SceneDomEvent, matched: RuleEvent) => {
        const holdMs = "interact" in trigger ? (trigger.holdMs ?? 0) : 0;
        const selector = "target" in trigger ? trigger.target : undefined;
        const element = isDefined(selector) ? matchTarget(event, selector) : undefined;
        if (holdMs <= 0 || matched.interaction !== "mouse-enter" || !isDefined(element)) return false;
        const hold: MouseHold = {
          scope,
          runKey: `${scope}#${sceneRun(stateRef.current, scope)}`,
          element,
          timer: setTimeout(() => {
            holdsRef.current.delete(hold);
            fire(scope, (_, index) => (index === ruleIndex ? matched : undefined));
          }, holdMs),
        };
        holdsRef.current.add(hold);
        return true;
      },
      /** Cancels the waits for the elements the mouse has just left. */
      leave: (scope: SceneScope, event: SceneDomEvent) => {
        for (const hold of holdsRef.current) {
          const left = hold.element.contains(event.target) && !(event.related && hold.element.contains(event.related));
          if (hold.scope !== scope || !left) continue;
          clearTimeout(hold.timer);
          holdsRef.current.delete(hold);
        }
      },
    }),
    [fire, stateRef],
  );
}

/** What {@link useGameRules} gives the game. */
export interface GameRules {
  /** Fires a scene's rules for an event in its templates. */
  onSceneEvent: (scope: SceneScope, event: SceneDomEvent) => void;
  /** The shown scenes' rules that the camera can fire. */
  cameraRules: CameraRuleTarget[];
  /** Fires the camera rule that watches the element a player interacted with. */
  onPlayerInteraction: (event: CameraRuleEvent) => void;
  /** What has happened to each player, for the camera to follow. */
  players: PlayerRegistry;
  /** Plays effects on players, and knows where their bodies are. */
  playerEffects: PlayerEffects;
  /** Gives rules and templates every player's position, in one change. */
  onPlayerPositions: (positions: PublishedPositions) => void;
  /** Reports that a running action has ended, with the element it ended on, if any. */
  onActionEnd: (actionId: number, ended?: EndedWith) => void;
  /** Gives rules and templates the QR codes the camera reads. */
  onQrCodes: OnQrCodes;
  /** The shown scenes' manual triggers, for the HUD menu. */
  manualTriggers: ManualTriggerControls;
}

/**
 * The game's player registry, and how its counts and positions, and the QR codes the camera reads, reach the session,
 * for rules and templates.
 */
function usePlayerSession(setGameState: Dispatch<SetStateAction<GameState>>, qrRules: QrRuleFiring) {
  const [players] = useState(() => new PlayerRegistry());
  useEffect(
    () =>
      players.onCounts((counts) =>
        setGameState((state) => ({ ...state, session: { ...state.session, players: counts } })),
      ),
    [players, setGameState],
  );
  const onPlayerPositions = useCallback(
    (positions: PublishedPositions) =>
      setGameState((state) => ({ ...state, session: { ...state.session, playerPositions: positions } })),
    [setGameState],
  );
  return { players, onPlayerPositions, onQrCodes: useQrCodes(setGameState, qrRules) };
}

/**
 * The rules' environment. Whether they log themselves for a debug recording is read as they fire, so starting a
 * recording doesn't make new callbacks for the camera and layout.
 */
const useRuleEnvironment = (gameId: GameId, expressions: GameExpressions): RuleEnvironment => {
  const [logging, scale] = [useLoggingRules(), useFloorScale()];
  return useMemo(
    () => ({
      gameId,
      expressions,
      scale,
      get logRules() {
        return logging.current;
      },
    }),
    [gameId, expressions, logging, scale],
  );
};

/**
 * Runs the shown scenes' rules: fires them for events inside their templates, when they are shown (`start`),
 * on timers (`every`, `after`), and when a `when` expression becomes true after any change.
 *
 * Rules change the game only through pure functions of the latest state, so events that arrive between renders
 * compose, and no rule ever receives `setGameState`.
 *
 * @param debug whether debug aids are on: scene videos then show their controls
 * @returns the handler for events inside a scene's templates, and the rules the camera can fire with their handler
 */
export function useGameRules(debug = false): GameRules {
  const { gameId, expressions } = useGameData();
  const { gameState, setGameState } = useGameState();
  const env = useRuleEnvironment(gameId, expressions);
  useForwardFiredRules(gameState.session.firedRules);
  const stateRef = useRef(gameState);
  useEffect(() => {
    stateRef.current = gameState;
  }, [gameState]);

  const fire: FireRules = useCallback(
    (scope, pick) => setGameState((previous) => fireRules(env, previous, scope, pick)),
    [env, setGameState],
  );
  const onActionEnd = useCallback(
    (actionId: number, ended?: EndedWith) => setGameState((previous) => endAction(env, previous, actionId, ended)),
    [env, setGameState],
  );
  const { players, ...published } = usePlayerSession(setGameState, { stateRef, fire });
  useSceneLifecycles(env, gameState, stateRef, fire);
  const mouseHolds = useMouseHolds(gameState, stateRef, fire);
  useWhenRules(env, gameState, setGameState, fire);
  useDelayedActions(env, gameState, setGameState);
  useSceneVideos(debug, { setGameState, stateRef, fire });
  const playerEffects = useGameEffects(gameState, { stateRef, setGameState, fire, players, onActionEnd, env });
  const { controls: manualTriggers, passes } = useManualTriggers(gameState, stateRef, fire);

  /** Fires a scene's rules for an event in its template. A click no rule takes moves on from the title screen. */
  const onSceneEvent = useCallback(
    (scope: SceneScope, event: SceneDomEvent) => {
      const scene = getShownScenes(stateRef.current).find((d) => d.scope === scope);
      if (!isDefined(scene)) return;
      if (event.kind === "mouseOut") mouseHolds.leave(scope, event);
      const events = (scene.component.rules ?? []).map((rule, ruleIndex) => {
        const matched = matchSceneEvent(rule.on, event);
        const held = isDefined(matched) && mouseHolds.start({ scope, ruleIndex }, rule.on, event, matched);
        return held ? undefined : matched;
      });
      if (events.some(isDefined)) {
        fire(scope, (_, ruleIndex) => events[ruleIndex]);
      } else if (event.kind === "click" && scope === overviewScope("game-overview-title")) {
        setGameState((previous) => leaveTitleScreen(previous) ?? previous);
      }
    },
    [fire, setGameState, mouseHolds],
  );

  /** Fires the camera rule that watches the element the player interacted with, naming the player for good. */
  const onPlayerInteraction = useCallback(
    (cameraEvent: CameraRuleEvent) => {
      if (!passes(cameraEvent)) return;
      const { scope, ruleIndex, element, interaction, player } = cameraEvent;
      const event = { id: element?.id ?? "", interaction, player, playerId: players.idOf(player) };
      fire(scope, (_, index) => (index === ruleIndex ? event : undefined));
    },
    [fire, players, passes],
  );

  const cameraRules = useMemo(() => getCameraRules(gameState), [gameState]);
  const camera = { cameraRules, onPlayerInteraction, players, playerEffects };
  return { onSceneEvent, onActionEnd, manualTriggers, ...camera, ...published };
}
