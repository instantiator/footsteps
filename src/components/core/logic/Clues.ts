import type { GameClueAction, GameClueData, GameDismissClueAction } from "../../../entities/data/scenes/GameClueData";
import type { GameAction } from "../../../entities/data/scenes/GameSceneData";
import type { GameState, SceneClues, SceneScope, ShowingClue } from "../../../entities/state/GameState";
import { isDefined } from "../../../util/ObjectUtils";
import { sceneRun } from "./GameStateUtils";
import { getShownScenes } from "./RenderDataUtils";
import { NO_EVENT, queueEffect } from "./RuleActions";

/** The clue scrolls the scene shown has shown in this run, and the one showing; none once that run has gone. */
export const sceneClues = (state: GameState): SceneClues | undefined => {
  const clues = state.session.clues;
  if (!isDefined(clues) || sceneRun(state, clues.scope) !== clues.run) return undefined;
  return getShownScenes(state).some(({ scope }) => scope === clues.scope) ? clues : undefined;
};

/**
 * Shows a clue scroll for a scene, in place of any showing, and plays its sound (which stops with the scene). A clue
 * from another scene, or another run of this one, starts the list of those shown afresh.
 */
export const showClue = (state: GameState, scope: SceneScope, clue: GameClueData): GameState => {
  const run = sceneRun(state, scope);
  const old = state.session.clues;
  const earlier = old?.scope === scope && old.run === run ? old.shown.filter(({ name }) => name !== clue.name) : [];
  const serial = state.session.nextEffectId;
  const clues: SceneClues = { scope, run, shown: [...earlier, clue], showing: { name: clue.name, serial } };
  const shown = { ...state, session: { ...state.session, clues, nextEffectId: serial + 1 } };
  if (!isDefined(clue.sound)) return shown;
  return queueEffect(
    { scene: { scope }, event: NO_EVENT },
    shown,
    { sound: clue.sound, stopWithScene: true },
    {
      delayMs: 0,
    },
  );
};

/** Dismisses the clue scroll showing, if any; those shown stay listed. */
export const dismissClue = (state: GameState): GameState => {
  const clues = state.session.clues;
  if (!isDefined(clues?.showing)) return state;
  return { ...state, session: { ...state.session, clues: { ...clues, showing: undefined } } };
};

/** The clue scroll showing, and its serial, while its scene's run is shown. */
export const shownClue = (state: GameState): (GameClueData & Pick<ShowingClue, "serial">) | undefined => {
  const clues = sceneClues(state);
  const showing = clues?.showing;
  const clue = clues?.shown.find(({ name }) => name === showing?.name);
  return isDefined(clue) && isDefined(showing) ? { ...clue, serial: showing.serial } : undefined;
};

/** Whether an action shows or dismisses a clue scroll. */
export const isClueAction = (action: GameAction): action is GameClueAction | GameDismissClueAction =>
  "clue" in action || "dismissClue" in action;

/** Shows or dismisses a clue scroll, for a rule in a scene. */
export const applyClueAction = (
  state: GameState,
  scope: SceneScope,
  action: GameClueAction | GameDismissClueAction,
): GameState => ("clue" in action ? showClue(state, scope, action.clue) : dismissClue(state));
