import type { GameChallengeId } from "../../../entities/data/GameChallengeData";
import type { GameStageId } from "../../../entities/data/GameStageData";
import type { GameState } from "../../../entities/state/GameState";
import { goToChallenge, enterStage } from "./GameClickUtils";
import { getShownScenes } from "./RenderDataUtils";
import { applyAnswer } from "./RuleActions";
import { resetChallenge, withoutFocus } from "./GameStateUtils";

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

/** Indents a challenge under its stage; a select can't style its options, so no-break spaces do it. */
const INDENT = "    ";

/** A stage or challenge's number, and its label if it has one, eg. "Stage 1: Ring collection". */
const named = (kind: string, number: string, label: string | undefined): string =>
  `${kind} ${number}${label ? `: ${label}` : ""}`;

/** Marks a completed entry, and a locked one. */
const mark = (completed: boolean, locked: boolean): string => (completed ? "✓ " : locked ? "🔒 " : "");

/**
 * The game's scenes, in order: its title and stages overview (if it has them), then each stage followed by its
 * challenges. Completed entries are marked and can still be picked, to reset them; locked ones can't be picked.
 * Stages and challenges are numbered, with their labels if they have them, eg. "Stage 2: Ring collection" and
 * "Challenge 2.1".
 */
export const sceneOptions = (state: GameState): SceneOption[] => {
  const { title, scenes } = state.gameData;
  const has = (purpose: string) => scenes.some((scene) => scene.purpose === purpose);
  const options: SceneOption[] = [];
  if (has("game-overview-title"))
    options.push({ label: `Title: ${title}`, disabled: false, target: { kind: "title" } });
  if (has("game-overview-stages"))
    options.push({ label: `Overview: ${title}`, disabled: false, target: { kind: "overview" } });
  state.stages.forEach(({ stage, completion, availability, challengeStates }, s) => {
    const locked = availability === "locked";
    options.push({
      label: `${mark(completion === "completed", locked)}${named("Stage", `${s + 1}`, stage.label)}`,
      disabled: locked,
      target: { kind: "stage", stageId: stage.id },
    });
    challengeStates.forEach(({ challenge, succeeded }, c) =>
      options.push({
        label: `${INDENT}${mark(succeeded, locked)}${named("Challenge", `${s + 1}.${c + 1}`, challenge.label)}`,
        disabled: locked,
        target: { kind: "challenge", stageId: stage.id, challengeId: challenge.id },
      }),
    );
  });
  return options;
};

/** The game state after going to a scene, or undefined if it can't be reached now (eg. it's completed). */
export const goTo = (state: GameState, target: SceneTarget): GameState | undefined => {
  const leaveStage = (overviewScene: "game-overview-title" | "game-overview-stages") =>
    withoutFocus({ ...state, current: { ...state.current, stageId: null, overviewScene } });
  switch (target.kind) {
    case "title":
      return leaveStage("game-overview-title");
    case "overview":
      return leaveStage("game-overview-stages");
    case "stage":
      return enterStage(state, target.stageId);
    case "challenge":
      return goToChallenge(state, target.stageId, target.challengeId);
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
