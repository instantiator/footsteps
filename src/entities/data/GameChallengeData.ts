import type { GameChallengeSolution } from "./GameChallengeSolution";
import type { GameGuideData } from "./GameGuideData";
import type { GameChallengeScene } from "./scenes/GameSceneData";

/** Unique identifier for a challenge within a stage. */
export type GameChallengeId = string;

/** Describes an individual challenge in the game */
export interface GameChallengeData {
  /** Unique id for this challenge, used when submitting and checking answers. */
  id: GameChallengeId;

  /** A very short name for the challenge, eg. "Ring collection", shown in the HUD's scene list. Optional. */
  label?: string;

  /** Scenes for this challenge, chosen by purpose: title, in progress, and completed. */
  scenes: GameChallengeScene[];

  /** How the player's answer is checked for this challenge. */
  solution: GameChallengeSolution;

  /** Reminders for the operator while the challenge is shown, eg. what to set out; shown in the HUD. Optional. */
  notes?: string;

  /** What the game guide shows for the challenge. Its notes and completion step are added after its steps. Optional. */
  gameGuideData?: GameGuideData;
}
