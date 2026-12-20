import type { GameData, GameId } from "../../src/entities/data/GameData";
import { createBlankGameState, type GameState } from "../../src/entities/state/GameState";
import sampleRepo from "./sample-repository.json";

export const simpleRepository = sampleRepo as { games: Record<GameId, GameData> };
export const simpleGameData: GameData = simpleRepository.games["simple-game"];
export const simpleGameState: GameState = createBlankGameState(simpleGameData);

/**
 * The sample game played by camera, with the given modules. Its riddles lose their typed answers, which a camera
 * player can't give (the rules compile warns about them).
 */
export const cameraGame = (modules: NonNullable<GameData["modules"]>): GameData => {
  const game = structuredClone(simpleGameData);
  game.modules = modules;
  for (const scene of game.stages.flatMap(({ challenges }) => challenges.flatMap(({ scenes }) => scenes))) {
    if ("contents" in scene.component) scene.component.contents.forEach((content) => delete content.showInput);
  }
  return game;
};
