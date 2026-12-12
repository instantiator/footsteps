import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import type { GameData, GameId } from "../entities/data/GameData";
import {
  FAILED_REPOSITORY,
  isGameReference,
  LOADING_REPOSITORY,
  type GameReference,
  type GameRepository,
  type LoadedGameRepository,
} from "../entities/GameRepository";
import type { GameSource } from "../entities/GameSource";
import { GameRepositoryContext } from "./GameRepositoryContext";
import { resolveRepositoryResets } from "../components/core/logic/NamedResets";
import { getBaseURL, getDirectoryURL } from "../util/ObjectUtils";

/** Props for {@link GameRepositoryProvider}. */
interface GameRepositoryProviderParams {
  source: GameSource;
  children: ReactNode;
}

/**
 * Where to fetch the repository from, or undefined for a raw repository, which is already in hand. A local path stays
 * relative to the site, as there is no window to resolve it against while prerendering.
 */
const repositoryURL = (source: GameSource): string | undefined => {
  switch (source.type) {
    case "RemoteRepository":
      return source.src.toString();
    case "LocalRepository":
      return `${import.meta.env.BASE_URL}${source.path}`;
    case "RawRepository":
      return undefined;
  }
};

/** Fetches JSON, failing on an error response rather than parsing the error page. */
const fetchJson = async (url: string): Promise<unknown> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
  return response.json();
};

/** Narrows fetched JSON to a repository; the validators check the rest of its shape. */
const isRepository = (value: unknown): value is GameRepository =>
  typeof value === "object" && value !== null && "games" in value;

/** Narrows fetched JSON to a game, for the same reason as {@link isRepository}. */
const isGame = (value: unknown): value is GameData => typeof value === "object" && value !== null && "stages" in value;

/** A referenced game, fetched, with the directory its own relative targets resolve against. */
const fetchGame = async (reference: GameReference, repositoryUrl: string | undefined) => {
  if (reference.type === "relative" && repositoryUrl === undefined)
    throw new Error("Raw repository does not support relative game files");
  const url = new URL(reference.target, repositoryUrl).toString();
  const game = await fetchJson(url);
  if (!isGame(game)) throw new Error(`${url} is not a game`);
  return { game, base: getDirectoryURL(new URL(url)).toString() };
};

/** A repository's games, once each has loaded (with the directory its relative targets resolve against) or failed. */
const loadedRepository = (
  entries: [GameId, { game: GameData; base: string | undefined } | Error][],
): LoadedGameRepository => {
  const loaded: LoadedGameRepository = { ready: true, loading: false, games: {}, gameBases: {}, gameErrors: {} };
  for (const [id, result] of entries) {
    if (result instanceof Error) {
      console.error(`Couldn't load game ${id}:`, result);
      loaded.gameErrors[id] = result.message;
    } else {
      loaded.games[id] = result.game;
      loaded.gameBases[id] = result.base;
    }
  }
  return loaded;
};

/**
 * Loads every game in a repository: inline ones resolve against the repository's directory (none for a raw
 * repository), referenced ones are fetched and resolve against their own file's. A game that fails is skipped, with
 * its error.
 */
const loadGames = async (repository: GameRepository, repositoryUrl: string | undefined) => {
  const repositoryBase = repositoryUrl === undefined ? undefined : getDirectoryURL(new URL(repositoryUrl)).toString();
  const entries = Object.entries(repository.games);
  const results = await Promise.allSettled(
    entries.map(async ([, entry]) =>
      isGameReference(entry) ? fetchGame(entry, repositoryUrl) : { game: entry, base: repositoryBase },
    ),
  );
  return loadedRepository(
    results.map((result, index) => [
      entries[index][0],
      result.status === "fulfilled"
        ? result.value
        : result.reason instanceof Error
          ? result.reason
          : new Error(String(result.reason)),
    ]),
  );
};

/** A raw repository's games when it references none, so it is ready on the first render; otherwise undefined. */
const inlineRepository = (source: GameSource): LoadedGameRepository | undefined => {
  if (source.type !== "RawRepository") return undefined;
  const games: [GameId, { game: GameData; base: undefined }][] = [];
  for (const [id, entry] of Object.entries(source.repository.games)) {
    if (isGameReference(entry)) return undefined;
    games.push([id, { game: entry, base: undefined }]);
  }
  return loadedRepository(games);
};

/** Provides the game repository from the given source, fetching it and the games it references. */
export default function GameRepositoryProvider({ source, children }: GameRepositoryProviderParams) {
  const url = repositoryURL(source);
  // What is loaded: a raw source is a new object each render, so its repository stands for it
  const input = source.type === "RawRepository" ? source.repository : url;
  const inline = useMemo(() => inlineRepository(source), [source]);
  // Tagged with its input, so a result for a previous source is never shown for the current one
  const [loaded, setLoaded] = useState<{ input: typeof input; repository: LoadedGameRepository }>();

  useEffect(() => {
    if (inline) return;
    let stale = false;
    const load = async () => {
      const absolute = typeof input === "string" ? new URL(input, getBaseURL()).toString() : undefined;
      const repository = absolute === undefined ? input : await fetchJson(absolute);
      if (!isRepository(repository)) throw new Error("Not a game repository");
      return loadGames(repository, absolute);
    };
    load()
      .then((repository) => !stale && setLoaded({ input, repository }))
      .catch((error: unknown) => {
        console.error(error);
        if (!stale) setLoaded({ input, repository: { ...FAILED_REPOSITORY, error: String(error) } });
      });
    return () => {
      stale = true;
    };
  }, [inline, input]);

  // Resolves each game's named reset scenes once here, so everything beneath sees each scene's own
  const repository = useMemo((): LoadedGameRepository => {
    if (inline) return resolveRepositoryResets(inline);
    return loaded && loaded.input === input ? resolveRepositoryResets(loaded.repository) : LOADING_REPOSITORY;
  }, [inline, input, loaded]);

  return <GameRepositoryContext.Provider value={{ source, repository }}>{children}</GameRepositoryContext.Provider>;
}
