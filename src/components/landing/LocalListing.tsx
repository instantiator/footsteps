import { useContext } from "react";
import type { LoadedGameRepository } from "../../entities/GameRepository";
import { GameRepositoryContext } from "../../providers/GameRepositoryContext";
import GameTile from "./GameTile";

/** A repository's promoted games, or the rest, in the repository's order. */
const gamesWhere = (games: LoadedGameRepository["games"], promoted: boolean) =>
  Object.entries(games).filter(([, game]) => (game.promoted === true) === promoted);

/**
 * The local repository's status while it loads or if it fails, and once ready a tile for each of its promoted games
 * (the Games tab) or for the rest (the Archive tab). The Games tab then says why any referenced game couldn't be loaded.
 */
export default function LocalListing({ promoted }: { promoted: boolean }) {
  const { repository } = useContext(GameRepositoryContext);

  return (
    <>
      {!repository.ready && <p>Status: {repository.error ?? "Loading..."}</p>}
      {repository.ready && (
        <div
          style={{
            display: "grid",
            // Tiles at least 14rem wide, unless the panel itself is narrower
            gridTemplateColumns: "repeat(auto-fill, minmax(min(14rem, 100%), 1fr))",
            gap: "1rem",
          }}
        >
          {gamesWhere(repository.games, promoted).map(([gameId, gameData]) => (
            <GameTile key={`game-key-${gameId}`} gameId={gameId} gameData={gameData} />
          ))}
        </div>
      )}
      {promoted &&
        Object.entries(repository.gameErrors).map(([gameId, error]) => (
          <p key={`game-error-${gameId}`}>
            Couldn't load {gameId}: {error}
          </p>
        ))}
    </>
  );
}
