import _ from "lodash";
import type { GameChallengeData, GameChallengeId } from "../../../entities/data/GameChallengeData";
import type { GameChallengeAnswer, GameChallengeAnswerValidation } from "../../../entities/data/GameChallengeSolution";
import type {
  GameSceneBase,
  GameOverviewScenePurpose,
  GameResetScene,
} from "../../../entities/data/scenes/GameSceneData";
import type { GameStageId } from "../../../entities/data/GameStageData";
import type { GameChallengeState } from "../../../entities/state/GameChallengeState";
import type { GameStageCompletionState, GameStageState } from "../../../entities/state/GameStageState";
import type { SceneScope, GameState } from "../../../entities/state/GameState";
import { isDefined } from "../../../util/ObjectUtils";
import { challengeScope, resetScope } from "./RenderDataUtils";
import { resetSceneOf } from "./NamedResets";

/**
 * Validates an answer for a given challenge, applying the solution's case and whitespace rules (all on by default).
 * @param challenge the challenge (with solution) to validate against
 * @param input the submitted input
 * @returns true if the answer is correct, otherwise a GameChallengeAnswerValidation[] describing the failures
 */
export function validateAnswer(
  challenge: GameChallengeData,
  input: GameChallengeAnswer,
): GameChallengeAnswerValidation[] | true {
  const solution = challenge.solution;
  let answer = input;
  let solutionAnswers = solution.answers;
  if (solution.ignoreCase ?? true) {
    answer = answer.toLowerCase();
    solutionAnswers = solutionAnswers.map((a) => a.toLowerCase());
  }
  if (solution.trimWhitespace ?? true) {
    answer = answer.trim();
    solutionAnswers = solutionAnswers.map((a) => a.trim());
  }
  if (solution.ignoreWhitespace ?? true) {
    answer = answer.replace(/\s+/g, "");
    solutionAnswers = solutionAnswers.map((a) => a.replace(/\s+/g, ""));
  }

  const isMatch = solutionAnswers.some((a) => a === answer);

  return isMatch ? true : [];
}

/**
 * Retrieves the current stage state and its active challenges from the game state.
 * @param gameState the current game state
 * @returns the current stage state and the chunk of challenges to show: the focused challenge's while any of it is
 * unsolved (see `GameSession.focusedChallenge`), otherwise the first with any unsolved; or nulls if no stage is open
 */
export const getActiveStageStateChallenges = (
  gameState: GameState,
): {
  /** The current stage's state, or null if no stage is open. */
  stageState: GameStageState | null;
  /** The challenges to show now, or null if no stage is open. */
  activeChallengeStates: GameChallengeState[] | null;
} => {
  if (!isDefined(gameState.current.stageId)) {
    return { stageState: null, activeChallengeStates: null };
  }
  const stageState = getStageState(gameState, gameState.current.stageId);
  const chunkedChallengeStates = getChunkedChallengeStates(stageState!);
  const currentChallengeStates =
    focusedChunk(gameState, chunkedChallengeStates) ?? getCurrentChallengeStates(chunkedChallengeStates);
  return { stageState: stageState ?? null, activeChallengeStates: currentChallengeStates ?? null };
};

/** The open stage's chunk holding the focused challenge, while any of that chunk is unsolved. */
const focusedChunk = (gameState: GameState, chunks: GameChallengeState[][]): GameChallengeState[] | undefined => {
  const focused = gameState.session.focusedChallenge;
  if (focused?.stageId !== gameState.current.stageId) return undefined;
  return chunks.find(
    (chunk) => chunk.some((c) => c.challenge.id === focused.challengeId) && chunk.some((c) => !c.succeeded),
  );
};

/** Forgets the focused challenge, if there is one. */
export const withoutFocus = (gameState: GameState): GameState =>
  gameState.session.focusedChallenge === null
    ? gameState
    : { ...gameState, session: { ...gameState.session, focusedChallenge: null } };

/**
 * Retrieves the stage state for the given stage id from the game state.
 * @param gameState the current game state
 * @param stageId the stage id to get the state for
 * @returns the GameStageState if found, otherwise undefined
 */
export const getStageState = (gameState: GameState, stageId: GameStageId): GameStageState | undefined =>
  gameState.stages.find((s) => s.stage.id === stageId);

/**
 * Chunks the challenge states for a given stage state according to its challengeChunking setting.
 * @param stageState the stage state containing challenges to chunk
 * @returns an array of arrays, each containing one or more GameChallengeStates
 */
export const getChunkedChallengeStates = (stageState: GameStageState): GameChallengeState[][] => {
  const stageData = stageState?.stage;
  const chunking = stageData?.challengeChunking ?? 1;
  return _.chunk(stageState?.challengeStates ?? [], chunking);
};

/**
 * Identifies the first chunk of challenge states that contains any still-active challenges.
 * @param chunkedChallengeStates the chunked challenge states to search through
 * @returns the first chunk containing any active challenges, or undefined if all are complete
 */
export const getCurrentChallengeStates = (
  chunkedChallengeStates: GameChallengeState[][],
): GameChallengeState[] | undefined => chunkedChallengeStates.find((chunk) => chunk.some((c) => !c.succeeded));

/**
 * Marks a challenge as succeeded, and advances the game accordingly.
 * The recommended stage (the first incomplete one) is unlocked. If that completes the stage, the game moves
 * straight to the recommended stage when `config.autoAdvanceStages` is set or there is no stages overview,
 * and otherwise returns to the stages overview.
 * Once every stage is complete, the overview switches to the finale scene.
 * @param gameState the current game state
 * @param stageId the stage id for the challenge
 * @param challengeId the challenge id to complete
 * @returns a new game state with the updates applied (the given state is not modified)
 * @throws if the stage or challenge has no state
 */
export function completeChallenge(gameState: GameState, stageId: GameStageId, challengeId: GameChallengeId): GameState {
  const stageState = getStageState(gameState, stageId);
  if (!isDefined(stageState)) {
    throw new Error(`No stage state found for stage id ${stageId}`);
  }
  const updatedStageState = markChallengeSucceeded(stageState, challengeId);
  const allStageChallengesComplete = updatedStageState.completion === "completed";

  const gameStateWithUpdatedStageState: GameState = {
    ...gameState,
    stages: gameState.stages.map((s) => (s.stage.id === stageId ? updatedStageState : s)),
  };

  const recommendedStageId = getRecommendedStageId(gameStateWithUpdatedStageState);

  const gameStateWithUpdatedStageStateAndUnlocks: GameState = {
    ...gameStateWithUpdatedStageState,
    stages: gameStateWithUpdatedStageState.stages.map((s) =>
      s.stage.id === recommendedStageId ? { ...s, availability: "unlocked" } : s,
    ),
  };

  const allStagesComplete = gameStateWithUpdatedStageStateAndUnlocks.stages.every((s) => s.completion === "completed");

  // On completing a stage, advance if the game asks to or has no stages overview to return to
  const advance =
    gameState.gameData.config?.autoAdvanceStages === true || !hasOverviewScene(gameState, "game-overview-stages");
  const newCurrentStageId = allStageChallengesComplete
    ? advance
      ? recommendedStageId
      : null
    : gameState.current.stageId;

  const completed: GameState = {
    ...gameStateWithUpdatedStageStateAndUnlocks,
    current: {
      ...gameState.current,
      stageId: newCurrentStageId,
      overviewScene: allStagesComplete
        ? calcFinaleOverviewScene(gameState)
        : allStageChallengesComplete && !advance
          ? "game-overview-stages" // even for a stage entered from the title
          : gameState.current.overviewScene,
    },
  };
  // Once the focused chunk is solved (or the stage closes), the stage goes back to showing its challenges in order
  const chunks = getChunkedChallengeStates(updatedStageState);
  return isDefined(focusedChunk(completed, chunks)) ? completed : withoutFocus(completed);
}

/**
 * Marks one challenge in a stage as succeeded, and the stage as completed
 * if that was its last outstanding challenge (otherwise partial).
 */
const markChallengeSucceeded = (stageState: GameStageState, challengeId: GameChallengeId): GameStageState => {
  const challengeState = stageState.challengeStates.find((c) => c.challenge.id === challengeId);
  if (!isDefined(challengeState)) {
    throw new Error(`No challenge state found for challenge id ${challengeId} in stage id ${stageState.stage.id}`);
  }
  const challengeStates = stageState.challengeStates.map((c) =>
    c.challenge.id === challengeId ? { ...challengeState, succeeded: true } : c,
  );
  const completion: GameStageCompletionState = challengeStates.every((c) => c.succeeded) ? "completed" : "partial";
  return { ...stageState, completion, challengeStates };
};

/** Whether the game defines an overview scene with the given purpose. */
const hasOverviewScene = (gameState: GameState, purpose: GameOverviewScenePurpose): boolean =>
  gameState.gameData.scenes.some((d) => d.purpose === purpose);

/**
 * The overview to show once every stage is complete: the finale scene if the game has one,
 * otherwise the title screen, otherwise the stages overview.
 */
const calcFinaleOverviewScene = (gameState: GameState): GameOverviewScenePurpose =>
  hasOverviewScene(gameState, "game-overview-complete")
    ? "game-overview-complete"
    : hasOverviewScene(gameState, "game-overview-title")
      ? "game-overview-title"
      : "game-overview-stages";

/**
 * Identifies the stage the player should tackle next: the first one that isn't completed.
 * @param gameState current game state
 * @returns the recommended stage id, or null if every stage is completed
 */
export const getRecommendedStageId = (gameState: GameState): GameStageId | null => {
  return gameState.stages.find((s) => s.completion !== "completed")?.stage.id ?? null;
};

/** How complete a stage is, from its challenges: all solved, some solved, or none. */
export const stageCompletion = (challengeStates: GameChallengeState[]): GameStageCompletionState =>
  challengeStates.every((c) => c.succeeded)
    ? "completed"
    : challengeStates.some((c) => c.succeeded)
      ? "partial"
      : "ready";

/** Which run of a scene this is; see `GameSession.sceneRuns`. 0 before it has first been shown. */
export const sceneRun = (state: GameState, scope: SceneScope): number => state.session.sceneRuns[scope] ?? 0;

/** Starts a new run of each of the given scenes, dropping the actions their last runs had running, unended. */
export const startSceneRuns = (state: GameState, scopes: Iterable<SceneScope>): GameState => {
  const sceneRuns = { ...state.session.sceneRuns };
  const restarted = new Set(scopes);
  for (const scope of restarted) sceneRuns[scope] = (sceneRuns[scope] ?? 0) + 1;
  const runningActions = Object.fromEntries(
    Object.entries(state.session.runningActions).filter(([, running]) => !restarted.has(running.scope)),
  );
  return { ...state, session: { ...state.session, sceneRuns, runningActions } };
};

/** A scene's scope, followed by those of its reset scene, and theirs. */
const withResetScopes = (scope: SceneScope, scene: GameSceneBase | GameResetScene): SceneScope[] => {
  const reset = resetSceneOf(scene);
  return isDefined(reset) ? [scope, ...withResetScopes(resetScope(scope), reset)] : [scope];
};

/**
 * Clears a challenge: it is unsolved again, its stage's completion follows, and its scenes' states are removed so
 * they start again from `initialState`. The stage's availability, and what is showing, are left alone.
 * @returns a new game state (the given state is not modified)
 * @throws if the stage or challenge has no state
 */
export function resetChallenge(gameState: GameState, stageId: GameStageId, challengeId: GameChallengeId): GameState {
  const stageState = getStageState(gameState, stageId);
  const challengeState = stageState?.challengeStates.find((c) => c.challenge.id === challengeId);
  if (!isDefined(stageState) || !isDefined(challengeState)) {
    throw new Error(`No challenge state found for challenge id ${challengeId} in stage id ${stageId}`);
  }
  const challengeStates = stageState.challengeStates.map((c) =>
    c === challengeState ? { ...c, succeeded: false } : c,
  );
  const updatedStageState = { ...stageState, challengeStates, completion: stageCompletion(challengeStates) };
  const scopes = new Set(challengeState.challenge.scenes.map((d) => challengeScope(stageId, challengeId, d.purpose)));
  const reset = forgetFinishedResets(
    {
      ...gameState,
      stages: gameState.stages.map((s) => (s === stageState ? updatedStageState : s)),
      sceneStates: _.omitBy(gameState.sceneStates, (_state, scope) => scopes.has(scope)),
    },
    scopes,
  );
  return startSceneRuns(
    reset,
    challengeState.challenge.scenes.flatMap((d) => withResetScopes(challengeScope(stageId, challengeId, d.purpose), d)),
  );
}

/** Forgets that the reset scenes of the given scenes (and theirs) were finished, so they show again. */
export const forgetFinishedResets = (gameState: GameState, sceneScopes: Iterable<SceneScope>): GameState => {
  const prefixes = Array.from(sceneScopes, (scope) => `${scope}/`);
  const finishedResets = gameState.session.finishedResets.filter(
    (scope) => !prefixes.some((prefix) => scope.startsWith(prefix)),
  );
  if (finishedResets.length === gameState.session.finishedResets.length) return gameState;
  return { ...gameState, session: { ...gameState.session, finishedResets } };
};
