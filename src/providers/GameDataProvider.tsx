import { useContext, useMemo, type ReactNode } from "react";
import { compileGameRules } from "../components/core/logic/GameRuleCompile";
import type { GameId } from "../entities/data/GameData";
import { isDefined } from "../util/ObjectUtils";
import { resolveResources } from "../util/ResourceUtils";
import GameContentCacheProvider from "./GameContentCacheProvider";
import { GameDataContext, type GameDataContextType } from "./GameDataContext";
import { GameRepositoryContext } from "./GameRepositoryContext";
import ResourceCacheProvider from "./ResourceCacheProvider";

interface GameDataProviderParams {
  /** The game to provide, picked from the repository. */
  id: GameId;
  /** Shown instead of the children until the game is ready (and when it can't be, unless its file failed to load). */
  loadingView?: ReactNode;
}

/** Provides the requested game's data, with its resources resolved, once the repository has it. */
export function GameDataProvider({ id, children, loadingView }: React.PropsWithChildren<GameDataProviderParams>) {
  const { repository } = useContext(GameRepositoryContext);
  const game = repository.ready && Object.hasOwn(repository.games, id) ? repository.games[id] : undefined;
  const gameBase = repository.gameBases[id];

  /** The game, or undefined while the repository loads, when it has no such game, or when the game is broken. */
  const data = useMemo((): GameDataContextType | undefined => {
    if (!repository.ready || !isDefined(game)) return undefined;
    let resources: Record<string, string>;
    try {
      resources = resolveResources(game.resources, gameBase);
    } catch (err) {
      console.error("Error loading game resources:", err);
      return undefined;
    }
    try {
      return { gameId: id, gameData: game, gameBase, resources, expressions: compileGameRules(game) };
    } catch (err) {
      console.error("Error in game rules:", err);
      return undefined;
    }
  }, [repository.ready, game, id, gameBase]);

  return isDefined(data) ? (
    <GameDataContext.Provider value={data}>
      {/* Keyed by game, so per-game state beneath (content cache, game state) starts afresh for each game */}
      <GameContentCacheProvider key={id}>
        <ResourceCacheProvider key={id} gameData={data.gameData} resources={data.resources}>
          {children}
        </ResourceCacheProvider>
      </GameContentCacheProvider>
    </GameDataContext.Provider>
  ) : Object.hasOwn(repository.gameErrors, id) ? (
    <p>Couldn't load this game: {repository.gameErrors[id]}</p>
  ) : (
    loadingView
  );
}
