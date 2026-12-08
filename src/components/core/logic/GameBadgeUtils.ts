import type { GameData } from "../../../entities/data/GameData";
import type { GameState } from "../../../entities/state/GameState";
import { isDefined } from "../../../util/ObjectUtils";
import { gameUsesQr } from "./GameQrCodes";
import { allScenes, gameCameraRequirement } from "./GamePermissionUtils";

/** The scene modes in the order indicators list them. */
const SCENE_MODES = ["2D", "2.5D"] as const;

/** What a game's tile and landing page show about it, worked out from its data and saved progress. */
export interface GameIndicators {
  /** The scene modes it uses: its own setting and every scene's, or `2D` when none says. */
  modes: (typeof SCENE_MODES)[number][];
  /** Whether it can't be played without the camera. */
  camera: boolean;
  /** Whether it has opening or closing music. */
  music: boolean;
  /** Whether it has sound effects: its own, or its rules'. */
  sfx: boolean;
  /** Whether it reads QR codes. */
  qr: boolean;
  /** How much of a saved game is done, as a whole percentage of its challenges; undefined with no save. */
  progress?: number;
}

/** How much of a saved game is done, as a whole percentage of its challenges. */
const percentComplete = (saved: GameState): number => {
  const challenges = saved.stages.flatMap((stage) => stage.challengeStates);
  const done = challenges.filter((challenge) => challenge.succeeded).length;
  return challenges.length === 0 ? 0 : Math.round((done / challenges.length) * 100);
};

/** A game's indicators, worked out from its data and saved progress so authors don't write them. */
export const gameIndicators = (gameData: GameData, saved?: GameState): GameIndicators => {
  const scenes = allScenes(gameData);
  const used = new Set([gameData.modules?.scene ?? "2D", ...scenes.map(({ scene }) => scene)]);
  const { openingMusicResource, closingMusicResource, stageOpenedSoundResource, stageCompletedSoundResource } =
    gameData.sounds ?? {};
  return {
    modes: SCENE_MODES.filter((mode) => used.has(mode)),
    camera: gameCameraRequirement(gameData) === "required",
    music: isDefined(openingMusicResource) || isDefined(closingMusicResource),
    sfx:
      isDefined(stageOpenedSoundResource) ||
      isDefined(stageCompletedSoundResource) ||
      scenes.some(({ component }) =>
        (component.rules ?? []).some((rule) => rule.do.some((action) => "sound" in action)),
      ),
    qr: gameUsesQr(gameData),
    progress: isDefined(saved) ? percentComplete(saved) : undefined,
  };
};
