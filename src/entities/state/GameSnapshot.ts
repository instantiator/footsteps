import type { PlayerCounts } from "../../components/camera/PlayerRegistry";
import type { PublishedPositions } from "../../components/camera/PositionPublisher";
import { weatherLevels } from "../../components/core/logic/WeatherSettings";
import type { GameId } from "../data/GameData";
import type { GameWeatherType } from "../data/scenes/GameWeatherData";
import type { GameState, PublishedQr, VideoState } from "./GameState";
import type { GameStageAvailabilityState, GameStageCompletionState } from "./GameStageState";

/**
 * A read-only view of a game's progress, for expressions and templates. It deliberately doesn't expose
 * `GameState`, so the internal shape can change without breaking games.
 */
export interface GameSnapshot {
  /** The game's id in the repository. */
  id: GameId;
  /** The game's title. */
  title: string;
  /** The settings that change how the game behaves. */
  config: {
    /** Whether each stage unlocks only after the previous one is completed. */
    sequential: boolean;
    /** Whether the game moves on to the next stage automatically. */
    autoAdvanceStages: boolean;
  };
  /** Each stage in order, with its progress. */
  stages: GameStageSummary[];
  /** What the player is looking at now. */
  current: {
    /** The open stage, or null while an overview shows. */
    stageId: string | null;
    /** The overview scene showing when no stage is open. */
    overviewScene: string | null;
  };
  /**
   * How many players there are, and where each one stands by number (`players.1.x`, `players.1.y`); see
   * `docs/player-tracking.md`.
   */
  players: PlayerCounts & PublishedPositions & PlayerExtremes;
  /** Each video on screen with an id, by id: `videos.intro.time`, `videos.intro.ended`. */
  videos: Record<string, VideoState>;
  /** The QR codes the camera can see, in % of the scene box: `qr.count`, `qr.texts`, `qr.corners`; see `docs/game-data.md`. */
  qr: PublishedQr;
  /** The weather on screen, by type: 0 when off, otherwise its intensity (0–1). */
  weather: Record<GameWeatherType, number>;
}

/**
 * The extremes of where the players stand, eg. "everyone is in the front third" is `players.rearmostY > 66.7`.
 * Each is undefined while no player has a position.
 */
export interface PlayerExtremes {
  /** The smallest y: the player furthest back. */
  rearmostY?: number;
  /** The largest y: the player furthest forward. */
  frontmostY?: number;
  /** The smallest x. */
  leftmostX?: number;
  /** The largest x. */
  rightmostX?: number;
}

/** The extremes of the players' positions; none without positions. */
export const playerExtremes = (positions: PublishedPositions): PlayerExtremes => {
  const points = Object.values(positions);
  if (points.length === 0) return {};
  const xs = points.map(({ x }) => x);
  const ys = points.map(({ y }) => y);
  return {
    rearmostY: Math.min(...ys),
    frontmostY: Math.max(...ys),
    leftmostX: Math.min(...xs),
    rightmostX: Math.max(...xs),
  };
};

/** One stage's progress. */
export interface GameStageSummary {
  /** The stage's id. */
  id: string;
  /** Whether the stage can be entered. */
  availability: GameStageAvailabilityState;
  /** How much of the stage is complete. */
  completion: GameStageCompletionState;
  /** Each challenge in the stage, in order. */
  challenges: GameChallengeSummary[];
}

/** One challenge's progress. */
export interface GameChallengeSummary {
  /** The challenge's id. */
  id: string;
  /** Whether the challenge has been solved. */
  succeeded: boolean;
}

/** Projects the game state into a snapshot. */
export const toGameSnapshot = (gameId: GameId, state: GameState): GameSnapshot => ({
  id: gameId,
  title: state.gameData.title,
  config: {
    sequential: state.gameData.config?.sequential ?? true,
    autoAdvanceStages: state.gameData.config?.autoAdvanceStages ?? false,
  },
  stages: state.stages.map((stage) => ({
    id: stage.stage.id,
    availability: stage.availability,
    completion: stage.completion,
    challenges: stage.challengeStates.map((c) => ({ id: c.challenge.id, succeeded: c.succeeded })),
  })),
  current: { ...state.current },
  players: {
    ...state.session.playerPositions,
    ...state.session.players,
    ...playerExtremes(state.session.playerPositions),
  },
  videos: state.session.videos,
  qr: state.session.qr,
  weather: weatherLevels(state),
});
