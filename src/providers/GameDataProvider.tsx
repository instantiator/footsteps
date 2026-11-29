import { useContext, useMemo, type ReactNode } from "react";
import { compileGameRules } from "../components/core/logic/GameRuleCompile";
import type { GameId } from "../entities/data/GameData";
import { isDefined } from "../util/ObjectUtils";
import { resolveResources } from "../util/ResourceUtils";
import GameContentCacheProvider from "./GameContentCacheProvider";
import {
  GameDataContext,
  GameDataLoadingContext,
  type GameDataContextType,
  type GameDataLoadingState,
} from "./GameDataContext";
import { GameRepositoryContext } from "./GameRepositoryContext";
import ResourceCacheProvider from "./ResourceCacheProvider";

interface GameDataProviderParams {
  /** The game to provide, picked from the repository. */
  id: GameId;
  /** Shown instead of the children until the game is ready (and when it can't be). */
  loadingView?: ReactNode;
}

/** Provides the requested game's data, with its resources resolved, once the repository has it. */
export function GameDataProvider({ id, children, loadingView }: React.PropsWithChildren<GameDataProviderParams>) {
  const { repository, source: repositorySource } = useContext(GameRepositoryContext);
  const game = repository.ready && Object.hasOwn(repository.games, id) ? repository.games[id] : undefined;

  const { data, loadingState } = useMemo((): { data?: GameDataContextType; loadingState: GameDataLoadingState } => {
    if (!repository.ready) return { loadingState: "waiting-for-repository" };
    if (!isDefined(game)) return { loadingState: "not-found" };
    let resources: Record<string, string>;
    try {
      resources = resolveResources(game.resources, repositorySource);
    } catch (err) {
      console.error("Error loading game resources:", err);
      return { loadingState: "resource-error" };
    }
    try {
      return {
        data: { gameId: id, gameData: game, resources, expressions: compileGameRules(game) },
        loadingState: "ready",
      };
    } catch (err) {
      console.error("Error in game rules:", err);
      return { loadingState: "rules-error" };
    }
  }, [repository.ready, game, id, repositorySource]);

  const loading = useMemo(() => ({ loadingState }), [loadingState]);

  return (
    <GameDataLoadingContext.Provider value={loading}>
      {isDefined(data) ? (
        <GameDataContext.Provider value={data}>
          {/* Keyed by game, so per-game state beneath (content cache, game state) starts afresh for each game */}
          <GameContentCacheProvider key={id}>
            <ResourceCacheProvider key={id} gameData={data.gameData} resources={data.resources}>
              {children}
            </ResourceCacheProvider>
          </GameContentCacheProvider>
        </GameDataContext.Provider>
      ) : (
        loadingView
      )}
    </GameDataLoadingContext.Provider>
  );
}
