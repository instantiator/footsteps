import { useContext } from "react";
import { Link } from "react-router";
import type { GameData, GameId } from "../../entities/data/GameData";
import { loadGameState } from "../../entities/state/GameStateStorage";
import { GameRepositoryContext } from "../../providers/GameRepositoryContext";
import { isDefined } from "../../util/ObjectUtils";
import { resolveResources } from "../../util/ResourceUtils";
import "./GamePanel.css";
import "./GameTile.css";
import GameBadges from "./GameBadges";

/** Props for {@link GameTile}. */
interface GameTileProps {
  /** The game's id, also its URL. */
  gameId: GameId;
  /** The game to show. */
  gameData: GameData;
}

/**
 * The absolute URL of a game's tile graphic, or undefined when it names none or it can't be resolved.
 *
 * NB. A game in a raw repository has no location, so its `relative` resources can't be resolved; the tile then
 * falls back to a plain background rather than failing the whole listing.
 */
function tileGraphicURL(gameData: GameData, gameBase: string | undefined): string | undefined {
  if (!isDefined(gameData.tileGraphic)) return undefined;
  try {
    return resolveResources(gameData.resources, gameBase)[gameData.tileGraphic];
  } catch (error) {
    console.warn(`Could not resolve tile graphic "${gameData.tileGraphic}":`, error);
    return undefined;
  }
}

/** A square, clickable tile: a game's title, id and description over its graphic, with its indicators below them. */
export default function GameTile({ gameId, gameData }: GameTileProps) {
  const { repository } = useContext(GameRepositoryContext);
  const graphic = tileGraphicURL(gameData, repository.gameBases[gameId]);

  return (
    <Link
      to={`/game/${gameId}`}
      className="game-tile"
      aria-label={`Play ${gameData.title}`}
      style={isDefined(graphic) ? { backgroundImage: `url("${graphic}")` } : undefined}
    >
      <div className="game-tile-panel game-panel">
        <h3>{gameData.title}</h3>
        <p className="game-tile-id">{gameId}</p>
        <p className="game-tile-description">{gameData.description}</p>
      </div>
      <GameBadges gameData={gameData} saved={loadGameState(gameId, gameData)} />
    </Link>
  );
}
