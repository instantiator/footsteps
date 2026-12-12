import { readdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import type { GameData, GameId } from "../../src/entities/data/GameData";

/** Where the site's own games live, one file each, as its repository references them. */
const GAMES_DIR = "public/games";

/** One of the site's own games, read from its file. */
export const localGame = (id: GameId): GameData =>
  JSON.parse(readFileSync(`${GAMES_DIR}/${id}.json`, "utf8")) as GameData;

/** Every one of the site's own games, by id. */
export const localGames = (): Record<GameId, GameData> =>
  Object.fromEntries(
    readdirSync(GAMES_DIR)
      .filter((name) => name.endsWith(".json"))
      .map((name) => [basename(name, ".json"), localGame(basename(name, ".json"))]),
  );
