import type { GameData, GameId } from "./data/GameData";

/**
 * A game kept in its own JSON file, which a repository points to. Its `relative` resources and templates resolve
 * against that file's directory.
 */
export interface GameReference {
  /** `relative` to the repository file's directory, or an absolute `url`. */
  type: "relative" | "url";
  /** Where the game's JSON file is. */
  target: string;
}

/** A repository's entry for one game: the game itself, or where to fetch it from. */
export type GameRepositoryEntry = GameData | GameReference;

/** A collection of games, keyed by id. This is the top level of a game repository JSON file. */
export interface GameRepository {
  /** The games in this repository, keyed by {@link GameId}: each written out inline, or referenced. */
  games: { [id: GameId]: GameRepositoryEntry };
}

/** True when the entry points to a game file rather than being the game: a game has no `type`. */
export const isGameReference = (entry: GameRepositoryEntry): entry is GameReference => "type" in entry;

/** A repository once loaded: every game written out in full, with where each one's relative paths resolve. */
export interface LoadedGameRepository {
  /** Set once the repository and its referenced games have loaded (each one, or its error). */
  ready: boolean;
  /** Set while the repository is being fetched. */
  loading: boolean;
  /** Why the repository itself couldn't be loaded. */
  error?: string;
  /** The games that loaded, keyed by {@link GameId}. */
  games: { [id: GameId]: GameData };
  /** The directory URL each game's `relative` targets resolve against; undefined when it has none (a raw repository). */
  gameBases: { [id: GameId]: string | undefined };
  /** Why each referenced game that failed couldn't be loaded. */
  gameErrors: { [id: GameId]: string };
}

/** Placeholder repository shown while a repository is being fetched. */
export const LOADING_REPOSITORY: LoadedGameRepository = {
  ready: false,
  loading: true,
  games: {},
  gameBases: {},
  gameErrors: {},
};

/** Placeholder repository used when a repository could not be loaded. */
export const FAILED_REPOSITORY: LoadedGameRepository = {
  ready: false,
  loading: false,
  games: {},
  gameBases: {},
  gameErrors: {},
};
