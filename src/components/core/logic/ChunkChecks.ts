import type { GameStageData } from "../../../entities/data/GameStageData";
import type { GameAvatarMode } from "../../../entities/data/scenes/GameAvatarData";
import type { GameSceneBase, GameSceneMode } from "../../../entities/data/scenes/GameSceneData";
import { isDefined } from "../../../util/ObjectUtils";

/* The load-time checks on a stage's chunks: the challenges it shows together. */

/**
 * Checks that each chunk of a stage's challenges, the ones shown together, has at most one that can turn the camera
 * on, so which challenge the camera is for is never in doubt.
 * @throws naming the stage and the challenges that share a chunk
 */
export const checkOneCameraPerChunk = (
  stage: GameStageData,
  stagePath: string,
  challengeModes: GameAvatarMode[][],
  chunkOf: (c: number) => number,
): void => {
  const withCamera = stage.challenges.flatMap(({ id }, c) =>
    challengeModes[c].includes("camera") ? [{ id, chunk: chunkOf(c) }] : [],
  );
  for (const [i, second] of withCamera.entries()) {
    const first = withCamera.slice(0, i).find(({ chunk }) => chunk === second.chunk);
    if (!isDefined(first)) continue;
    throw new Error(
      `${stagePath}: challenges "${first.id}" and "${second.id}" are shown together (challengeChunking ` +
        `${stage.challengeChunking}) and both can turn the camera on; only one challenge in each chunk can`,
    );
  }
};

/** The scene mode a set of scenes declares, as `resolveSceneMode` reads it: `2.5D` if any says so, else `2D` if any. */
export const declaredSceneMode = (scenes: readonly GameSceneBase[]): GameSceneMode | undefined =>
  (["2.5D", "2D"] as const).find((mode) => scenes.some(({ scene }) => scene === mode));

/**
 * Checks that challenges shown side by side are all 2D: in 2.5D they would split one floor box between them.
 * @throws naming the stage and the first challenge in a shared chunk that would be 2.5D
 */
export const checkChunksAre2D = (
  stage: GameStageData,
  stagePath: string,
  inherited: GameSceneMode | undefined,
  chunkOf: (c: number) => number,
): void => {
  const fromStage = declaredSceneMode(stage.scenes ?? []) ?? inherited ?? "2D";
  for (const [c, { id, scenes }] of stage.challenges.entries()) {
    const shared = stage.challenges.some((_, other) => other !== c && chunkOf(other) === chunkOf(c));
    if (!shared || (declaredSceneMode(scenes) ?? fromStage) === "2D") continue;
    throw new Error(
      `${stagePath}: challenge "${id}" is shown beside others (challengeChunking ${stage.challengeChunking}) ` +
        `but is 2.5D; challenges shown together must be 2D, so give each "scene": "2D"`,
    );
  }
};
