import { useContext } from "react";
import type { LoadedGameRepository } from "../../entities/GameRepository";
import { GameRepositoryContext } from "../../providers/GameRepositoryContext";
import GameTile from "./GameTile";

/** A repository's games, promoted ones first, each group in the repository's order. */
const promotedFirst = (games: LoadedGameRepository["games"]) =>
  Object.entries(games).sort(([, a], [, b]) => Number(b.promoted === true) - Number(a.promoted === true));

/**
 * The local repository's status while it loads or if it fails, and once ready a tile for each of its games, then why
 * any referenced game couldn't be loaded.
 */
export default function LocalListing() {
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
          {promotedFirst(repository.games).map(([gameId, gameData]) => (
            <GameTile key={`game-key-${gameId}`} gameId={gameId} gameData={gameData} />
          ))}
        </div>
      )}
      {Object.entries(repository.gameErrors).map(([gameId, error]) => (
        <p key={`game-error-${gameId}`}>
          Couldn't load {gameId}: {error}
        </p>
      ))}
    </>
  );
}
