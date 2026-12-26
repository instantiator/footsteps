import type { GameTransitionData } from "./scenes/GameTransitionData";
import type { GameChallengeData } from "./GameChallengeData";
import type { GameGuideData } from "./GameGuideData";
import type { GameStageScene } from "./scenes/GameSceneData";

/** Unique identifier for a stage within a game. */
export type GameStageId = string;

/**
 * Describes a game stage - including its scenes, and the challenges it contains.
 * A stage may contain more than one challenge, and may group its challenges together.
 */
export interface GameStageData {
  /** Unique id for this stage, referenced by `enterStage` actions in scene rules. */
  id: GameStageId;

  /** A very short name for the stage, eg. "Ring collection", shown in the HUD's scene list. Optional. */
  label?: string;

  /** Scenes shown behind this stage's challenges (purpose `shared`). Optional. */
  scenes?: GameStageScene[];

  /** Whether the game's overview shows behind this stage, for stages drawn over it. Default: false. */
  showOverview?: boolean;

  /** How the game moves to this stage's scenes, over the game's setting and under its scenes' own. */
  transition?: GameTransitionData;

  /** How many challenges to show together at once in the stage layout. Default: 1. */
  challengeChunking?: number;

  /** The challenges in this stage, in the order they are presented. */
  challenges: GameChallengeData[];

  /** What the game guide shows for the stage, above its challenges, eg. getting there from the map. Optional. */
  gameGuideData?: GameGuideData;
}
