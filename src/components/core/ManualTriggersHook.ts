import { createContext, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import type { GameSceneComponentBase } from "../../entities/data/scenes/GameSceneData";
import type { GamePresenceCondition } from "../../entities/data/scenes/GameTriggerData";
import type { GameState, SceneScope } from "../../entities/state/GameState";
import { isDefined } from "../../util/ObjectUtils";
import { fireRules, NO_EVENT, triggerInteractions, type RuleEvent } from "./logic/GameRuleUtils";
import { sceneRun } from "./logic/GameStateUtils";
import { PresenceOverrides, presenceOf, type PresenceEdge, type PresenceState } from "./logic/PresenceOverrides";
import { getShownScenes } from "./logic/RenderDataUtils";
import type { CameraRuleEvent } from "./layout/PlayerInteractionHook";

/** A shown scene's manual trigger, as the HUD menu lists it. */
export interface ManualTriggerState {
  /** The scene it belongs to. */
  scope: SceneScope;
  /** Its id in the scene. */
  id: string;
  /** What the menu shows. */
  name: string;
  /** Where the menu sorts it, if anywhere in particular. */
  order?: number;
  /**
   * For a trigger with overrides: its conditions taken together. Detected and acting if any condition is; the override
   * is the same for all, as the menu sets them together.
   */
  presence?: PresenceState;
}

/** What the HUD menu can do with the shown scenes' manual triggers. */
export interface ManualTriggerControls {
  /** The shown scenes' manual triggers, as they are now. */
  states: () => ManualTriggerState[];
  /** Fires the trigger's `manual` rules, and the `-enter` rules of its overrides, changing no override. */
  fire: (scope: SceneScope, id: string) => void;
  /** Forces the trigger's overrides on or off, or back to what the camera sees (undefined). */
  set: (scope: SceneScope, id: string, override: boolean | undefined) => void;
}

/** The manual triggers for the HUD menu; undefined outside a game. */
export const ManualTriggersContext = createContext<ManualTriggerControls | undefined>(undefined);

/** Fires chosen rules of one scene. */
type FireRules = (scope: SceneScope, pick: Parameters<typeof fireRules>[3]) => void;

/** The presence conditions a scene's manual triggers can override. */
export const sceneConditions = (component: GameSceneComponentBase): GamePresenceCondition[] =>
  (component.manualTriggers ?? []).flatMap(({ overrides }) => overrides ?? []);

/** Whether a rule fires for this interaction on the condition's target. */
const pickFor =
  ({ target }: GamePresenceCondition, interaction: string) =>
  (on: Parameters<Parameters<typeof fireRules>[3]>[0]): RuleEvent | undefined =>
    "interact" in on && on.target === target && triggerInteractions(on).some((i) => i === interaction)
      ? { ...NO_EVENT, interaction }
      : undefined;

/** Forgets who is in scenes that reset, and the overrides of those no longer shown. */
function useForgetOnSceneChange(gameState: GameState, presence: PresenceOverrides) {
  const runsRef = useRef(new Map<SceneScope, number>());
  useEffect(() => {
    const runs = new Map(getShownScenes(gameState).map(({ scope }) => [scope, sceneRun(gameState, scope)]));
    for (const [scope, run] of runsRef.current) {
      if (!runs.has(scope)) presence.forget(scope, false);
      else if (runs.get(scope) !== run) presence.forget(scope);
    }
    runsRef.current = runs;
  }, [gameState, presence]);
}

/**
 * Whether a camera event reaches its rule, following the conditions manual triggers override on the way: not while its
 * condition is overridden, nor if it is the other half of a pair the rule only asked for to follow the condition.
 */
const cameraEventPasses = (state: GameState, presence: PresenceOverrides, event: CameraRuleEvent): boolean => {
  const scene = getShownScenes(state).find((shown) => shown.scope === event.scope);
  const on = scene?.component.rules?.[event.ruleIndex]?.on;
  if (!isDefined(scene) || !isDefined(on) || !("interact" in on)) return true;
  const ownsInteraction = triggerInteractions(on).some((i) => i === event.interaction);
  const read = presenceOf(event.interaction);
  const condition = sceneConditions(scene.component).find((c) => c.interact === read?.group && c.target === on.target);
  return isDefined(read) && isDefined(condition)
    ? presence.observe({ scope: event.scope, ...condition }, read.edge, whoIn(event)) && ownsInteraction
    : ownsInteraction;
};

/** Identifies a player in one element, so their exit matches their enter. */
const whoIn = ({ player, element }: CameraRuleEvent): string => `${player}:${element?.id ?? ""}`;

/** A trigger's conditions taken together, or undefined if it overrides none. */
const combinedState = (each: PresenceState[]): PresenceState | undefined => {
  const [first] = each;
  if (!isDefined(first)) return undefined;
  return {
    detected: each.some(({ detected }) => detected),
    override: first.override,
    acting: each.some(({ acting }) => acting),
  };
};

/** The shown scenes' manual triggers, with their conditions' states. */
const manualTriggerStates = (state: GameState, presence: PresenceOverrides): ManualTriggerState[] =>
  getShownScenes(state).flatMap(({ scope, component }) =>
    (component.manualTriggers ?? []).map(({ id, name, order, overrides }) => ({
      scope,
      id,
      name,
      order,
      presence: combinedState((overrides ?? []).map((condition) => presence.state({ scope, ...condition }))),
    })),
  );

/** What {@link useManualTriggers} gives the rules. */
interface ManualTriggers {
  /** For the HUD menu. */
  controls: ManualTriggerControls;
  /** Whether a camera event should reach its rule. */
  passes: (event: CameraRuleEvent) => boolean;
}

/**
 * Runs the shown scenes' manual triggers for the HUD menu, and stands between the camera and the rules for the
 * presence conditions they override.
 */
export function useManualTriggers(
  gameState: GameState,
  stateRef: RefObject<GameState>,
  fire: FireRules,
): ManualTriggers {
  const [presence] = useState(() => new PresenceOverrides());
  useForgetOnSceneChange(gameState, presence);

  const triggerOf = useCallback(
    (scope: SceneScope, id: string) =>
      getShownScenes(stateRef.current)
        .find((scene) => scene.scope === scope)
        ?.component.manualTriggers?.find((trigger) => trigger.id === id),
    [stateRef],
  );
  const passes = useCallback(
    (event: CameraRuleEvent) => cameraEventPasses(stateRef.current, presence, event),
    [presence, stateRef],
  );
  const fireEdge = useCallback(
    (scope: SceneScope, condition: GamePresenceCondition, edge: PresenceEdge) =>
      fire(scope, pickFor(condition, `${condition.interact}-${edge}`)),
    [fire],
  );

  const controls = useMemo(
    (): ManualTriggerControls => ({
      states: () => manualTriggerStates(stateRef.current, presence),
      fire: (scope, id) => {
        const trigger = triggerOf(scope, id);
        if (!isDefined(trigger)) return;
        fire(scope, (on) => ("manual" in on && on.manual === id ? NO_EVENT : undefined));
        (trigger.overrides ?? []).forEach((condition) => fireEdge(scope, condition, "enter"));
      },
      set: (scope, id, override) =>
        (triggerOf(scope, id)?.overrides ?? []).forEach((condition) => {
          const edge = presence.set({ scope, ...condition }, override);
          if (isDefined(edge)) fireEdge(scope, condition, edge);
        }),
    }),
    [fire, fireEdge, presence, stateRef, triggerOf],
  );
  return { controls, passes };
}
