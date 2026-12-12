import type { GameData, GameId } from "../../src/entities/data/GameData";
import { createBlankGameState, type GameState } from "../../src/entities/state/GameState";
import sampleRepo from "./sample-repository.json";

export const simpleRepository = sampleRepo as { games: Record<GameId, GameData> };
export const simpleGameData: GameData = simpleRepository.games["simple-game"];
export const simpleGameState: GameState = createBlankGameState(simpleGameData);
