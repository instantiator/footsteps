import type { GameState } from "../../../entities/state/GameState";
import {
  DEFAULT_INTERACTION_THRESHOLD,
  GAME_INTERACTIONS,
  POINTER_INTERACTIONS,
} from "../../../entities/data/scenes/GameSceneData";
import type { GameInteractTrigger, GamePresenceCondition } from "../../../entities/data/scenes/GameTriggerData";
import type { CameraRuleTarget } from "../layout/PlayerInteractionHook";
import type { CameraInteraction } from "../../camera/PlayerMonitor";
import { sceneConditions } from "../ManualTriggersHook";
import { sceneRun } from "./GameStateUtils";
import { triggerInteractions } from "./GameRuleUtils";
import { getShownScenes } from "./RenderDataUtils";
import { presenceOf } from "./PresenceOverrides";

/** Whether an interaction comes from a mouse or pointer, so the camera ignores it. */
const isPointerInteraction = (interaction: string): boolean =>
  POINTER_INTERACTIONS.some((pointer) => pointer === interaction);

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
export const getCameraRules = (state: GameState): CameraRuleTarget[] =>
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
