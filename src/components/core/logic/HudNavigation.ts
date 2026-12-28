import _ from "lodash";
import type { GameChallengeId } from "../../../entities/data/GameChallengeData";
import type { GameStageId } from "../../../entities/data/GameStageData";
import type { GameState } from "../../../entities/state/GameState";
import { goToChallenge, enterStage } from "./GameClickUtils";
import { getShownScenes } from "./RenderDataUtils";
import { applyAnswer, NO_EVENT, queueEffect } from "./RuleActions";
import { completeChallenge, resetChallenge, withoutFocus } from "./GameStateUtils";
import { findChallengeState } from "./GameDataUtils";
import type { GameFeedbackAction } from "../../../entities/data/scenes/GameSceneData";
import type { GameResourceDefinitions } from "../../../entities/data/GameData";

/** The title screen or the stages overview. */
interface OverviewTarget {
  /** Which overview. */
  kind: "title" | "overview";
}

/** A stage. */
interface StageTarget {
  /** Marks a stage. */
  kind: "stage";
  /** The stage. */
  stageId: GameStageId;
}

/** A challenge, by its stage. */
interface ChallengeTarget {
  /** Marks a challenge. */
  kind: "challenge";
  /** The challenge's stage. */
  stageId: GameStageId;
  /** The challenge. */
  challengeId: GameChallengeId;
}

/** A place in the game the HUD's scene list offers. */
export type SceneTarget = OverviewTarget | StageTarget | ChallengeTarget;

/** One entry in the HUD's scene list. */
export interface SceneOption {
  /** What the entry shows. */
  label: string;
  /** Whether it can't be picked: a locked stage or challenge. */
  disabled: boolean;
  /** Where picking it goes, or what it resets. */
  target: SceneTarget;
}

/** Indents a challenge under its stage: a select can't style its options, and collapses ordinary spaces, so no-break spaces do it. */
const INDENT = "\u00a0".repeat(4);

/** A stage or challenge's number, and its label if it has one, eg. "Stage 1: Ring collection". */
const named = (kind: string, number: string, label: string | undefined): string =>
  `${kind} ${number}${label ? `: ${label}` : ""}`;

/** Marks a completed entry, and a locked one. */
const mark = (completed: boolean, locked: boolean): string => (completed ? "✓ " : locked ? "🔒 " : "");

/**
 * The game's scenes, in order: its title and stages overview (if it has them), then each stage followed by its
 * challenges. Completed entries are marked and can still be picked, to reset them; locked ones can't be picked,
 * unless `allowLocked`, for testing. Stages and challenges are numbered, with their labels if they have them, eg.
 * "Stage 2: Ring collection" and "Challenge 2.1".
 */
export const sceneOptions = (state: GameState, allowLocked = false): SceneOption[] => {
  const { title, scenes } = state.gameData;
  const has = (purpose: string) => scenes.some((scene) => scene.purpose === purpose);
  const options: SceneOption[] = [];
  if (has("game-overview-title"))
    options.push({ label: `Title: ${title}`, disabled: false, target: { kind: "title" } });
  if (has("game-overview-stages"))
    options.push({ label: `Overview: ${title}`, disabled: false, target: { kind: "overview" } });
  state.stages.forEach(({ stage, completion, availability, challengeStates }, s) => {
    const locked = availability === "locked";
    const disabled = locked && !allowLocked;
    options.push({
      label: `${mark(completion === "completed", locked)}${named("Stage", `${s + 1}`, stage.label)}`,
      disabled,
      target: { kind: "stage", stageId: stage.id },
    });
    challengeStates.forEach(({ challenge, succeeded }, c) =>
      options.push({
        label: `${INDENT}${mark(succeeded, locked)}${named("Challenge", `${s + 1}.${c + 1}`, challenge.label)}`,
        disabled,
        target: { kind: "challenge", stageId: stage.id, challengeId: challenge.id },
      }),
    );
  });
  return options;
};

/**
 * Where the game is now, as the scene list names it: the title, else the overview (for the stages map and the end), or
 * the open stage, or its challenge if one was gone to.
 */
export const currentTarget = (state: GameState): SceneTarget => {
  const { stageId, overviewScene } = state.current;
  if (stageId === null) return { kind: overviewScene === "game-overview-title" ? "title" : "overview" };
  const focused = state.session.focusedChallenge;
  return focused?.stageId === stageId
    ? { kind: "challenge", stageId, challengeId: focused.challengeId }
    : { kind: "stage", stageId };
};

/** The stage and challenge the operator's notes are for, named as in the scene list, and the challenge's notes. */
export interface OperatorNotes {
  /** The stage open, eg. "Stage 2: Ring collection". */
  stage: string;
  /** The challenge shown, eg. "Challenge 2.1", if one is. */
  challenge?: string;
  /** The challenge's notes, if it has any. */
  notes?: string;
}

/** The open stage's challenge on show: the one the operator chose to go to, if it is shown, or else the first shown. */
const shownChallengeId = (state: GameState): GameChallengeId | undefined => {
  const shown = getShownScenes(state).flatMap(({ challengeId }) => (challengeId === undefined ? [] : [challengeId]));
  const focused = state.session.focusedChallenge?.challengeId;
  return focused !== undefined && shown.includes(focused) ? focused : shown[0];
};

/**
 * The notes for the open stage's challenge on show (see `shownChallengeId`). Undefined with no stage open.
 */
export const operatorNotes = (state: GameState): OperatorNotes | undefined => {
  const s = state.stages.findIndex(({ stage }) => stage.id === state.current.stageId);
  if (s < 0) return undefined;
  const { stage, challengeStates } = state.stages[s];
  const challengeId = shownChallengeId(state);
  const c = challengeStates.findIndex(({ challenge }) => challenge.id === challengeId);
  const stageName = named("Stage", `${s + 1}`, stage.label);
  if (c < 0) return { stage: stageName };
  const { challenge } = challengeStates[c];
  return {
    stage: stageName,
    challenge: named("Challenge", `${s + 1}.${c + 1}`, challenge.label),
    notes: challenge.notes,
  };
};

/** Where a game is up to, as its guide follows it: sent whole on every change, so a guide can join at any time. */
export interface GameProgressData {
  /** The stage open, or null while an overview (the title, the map, the end) shows. */
  stageId: GameStageId | null;
  /** The open stage's challenge on show, or null if none is. */
  challengeId: GameChallengeId | null;
  /** The solved challenges, as `stage/challenge` ids. */
  solved: string[];
}

/** The game's progress, for its guide. */
export const progressOf = (state: GameState): GameProgressData => ({
  stageId: state.current.stageId,
  challengeId: state.current.stageId === null ? null : (shownChallengeId(state) ?? null),
  solved: state.stages.flatMap(({ stage, challengeStates }) =>
    challengeStates.filter(({ succeeded }) => succeeded).map(({ challenge }) => `${stage.id}/${challenge.id}`),
  ),
});

/** The game state with a stage unlocked, so the operator can go to it out of turn. */
const unlocked = (state: GameState, stageId: GameStageId): GameState => ({
  ...state,
  stages: state.stages.map((stage) =>
    stage.stage.id === stageId && stage.availability === "locked" ? { ...stage, availability: "unlocked" } : stage,
  ),
});

/**
 * The game state after going to a scene, or undefined if it can't be reached now (eg. it's completed). With
 * `allowLocked`, for testing, a locked stage is unlocked to go there.
 */
export const goTo = (state: GameState, target: SceneTarget, allowLocked = false): GameState | undefined => {
  const leaveStage = (overviewScene: "game-overview-title" | "game-overview-stages") =>
    withoutFocus({ ...state, current: { ...state.current, stageId: null, overviewScene } });
  switch (target.kind) {
    case "title":
      return leaveStage("game-overview-title");
    case "overview":
      return leaveStage("game-overview-stages");
    case "stage":
      return enterStage(allowLocked ? unlocked(state, target.stageId) : state, target.stageId);
    case "challenge":
      return goToChallenge(allowLocked ? unlocked(state, target.stageId) : state, target.stageId, target.challengeId);
  }
};

/** The challenges a target resets that are solved: the challenge itself, or each in the stage. */
const solvedIn = (state: GameState, target: SceneTarget): { stageId: GameStageId; challengeId: GameChallengeId }[] =>
  target.kind === "stage" || target.kind === "challenge"
    ? state.stages
        .filter(({ stage }) => stage.id === target.stageId)
        .flatMap(({ stage, challengeStates }) =>
          challengeStates
            .filter(
              ({ challenge, succeeded }) =>
                succeeded && (target.kind === "stage" || challenge.id === target.challengeId),
            )
            .map(({ challenge }) => ({ stageId: stage.id, challengeId: challenge.id })),
        )
    : [];

/** Whether Reset can act on a target: it has something solved to make playable again. */
export const canReset = (state: GameState, target: SceneTarget): boolean => solvedIn(state, target).length > 0;

/** The game state with a solved challenge, or a stage's solved challenges, playable again; what is showing stays. */
export const resetTo = (state: GameState, target: SceneTarget): GameState =>
  solvedIn(state, target).reduce(
    (reset, { stageId, challengeId }) => resetChallenge(reset, stageId, challengeId),
    state,
  );

/** What the HUD's close button does now: the question it asks, and the state after it, or none to leave the game. */
export interface CloseStep {
  /** The confirmation to ask, eg. "Close this challenge?". */
  question: string;
  /** The game state after closing, or undefined when closing leaves for the game's landing page. */
  next?: GameState;
}

/**
 * Closing steps back one level: a challenge picked in a stage of several back to its stage, a stage (or a lone
 * challenge) back to the overview, and the overview out to the game's landing page.
 */
export const closeStep = (state: GameState): CloseStep => {
  const { stageId } = state.current;
  if (stageId === null) return { question: "Close this game?" };
  const stage = state.stages.find((each) => each.stage.id === stageId);
  const focused = state.session.focusedChallenge;
  if (focused?.stageId === stageId && (stage?.challengeStates.length ?? 0) > 1)
    return { question: "Close this challenge?", next: withoutFocus(state) };
  return {
    question: "Close this stage?",
    next: withoutFocus({ ...state, current: { ...state.current, stageId: null } }),
  };
};

/** The game state after a keyword typed in the HUD is given as the answer to each challenge on screen. */
export const answerShown = (state: GameState, keyword: string): GameState =>
  getShownScenes(state)
    .filter(({ challengeId }) => challengeId !== undefined)
    .reduce((answered, scene) => applyAnswer(answered, scene, keyword), state);

/** The challenges on screen not yet solved, each once, as the games master can complete them from the HUD. */
export const unsolvedShown = (
  state: GameState,
): {
  /** The stage the challenge is in. */
  stageId: GameStageId;
  /** The unsolved challenge. */
  challengeId: GameChallengeId;
}[] =>
  _.uniqBy(
    getShownScenes(state).flatMap(({ stageId, challengeId }) =>
      stageId !== undefined && challengeId !== undefined && !findChallengeState(state, stageId, challengeId).succeeded
        ? [{ stageId, challengeId }]
        : [],
    ),
    ({ stageId, challengeId }) => `${stageId}/${challengeId}`,
  );

/** The game state after the HUD completes each challenge on screen, as a right answer would. */
export const completeShown = (state: GameState): GameState =>
  unsolvedShown(state).reduce((done, { stageId, challengeId }) => completeChallenge(done, stageId, challengeId), state);

/** The scope of effects the HUD asks for: no scene's, as they have no target in one to look up. */
const HUD_SCOPE = "hud";

/** The game state with a sound or reward from the HUD waiting to play, as a rule's would, a reward on each player. */
export const queueHudEffect = (state: GameState, effect: GameFeedbackAction): GameState =>
  queueEffect({ scene: { scope: HUD_SCOPE }, event: NO_EVENT }, state, effect, { delayMs: 0 });

/** Endings of files the browser plays as sounds. ponytail: decided by extension; add a resource `kind` if one has none. */
const AUDIO = /\.(mp3|wav|ogg|oga|m4a|aac|flac|opus|weba)$/i;

/** The names of a game's resources that are sounds, for the HUD to play. */
export const soundResources = (resources: GameResourceDefinitions | undefined): string[] =>
  Object.entries(resources ?? {})
    .filter(([, { target }]) => AUDIO.test(target.split(/[?#]/)[0]))
    .map(([name]) => name);
