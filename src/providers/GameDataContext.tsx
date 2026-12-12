import { createContext } from "react";
import type { GameExpressions } from "../components/core/logic/GameRuleUtils";
import type { GameData, GameId } from "../entities/data/GameData";

/** The requested game, once loaded. */
export interface GameDataContextType {
  /** The game's authored data. */
  gameData: GameData;
  /** The game's id in the repository. */
  gameId: GameId;
  /** The directory URL the game's `relative` targets resolve against; undefined when it has none. */
  gameBase: string | undefined;
  /** The game's resource URLs, resolved to absolute URLs by resource name. */
  resources: Record<string, string>;
  /** Every expression in the game's rules, compiled. */
  expressions: GameExpressions;
}

/** The loaded game; only available once it is ready. */
export const GameDataContext = createContext<GameDataContextType>(null!);
