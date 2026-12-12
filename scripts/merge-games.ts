import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { format, resolveConfig } from "prettier";

/** Where each game's own file lives, as `<id>.json`. */
const GAMES_DIR = "public/games";

/** The site's repository, generated from {@link GAMES_DIR}: edit the game files, not this. */
const REPOSITORY_FILE = "public/game-repository.json";

/**
 * Builds the site's repository from one file per game, keyed by file name, so each game can be edited on its own.
 * Usage: node scripts/merge-games.ts
 */
async function main(): Promise<void> {
  const files = (await readdir(GAMES_DIR)).filter((name) => name.endsWith(".json")).sort();
  const games: Record<string, Record<string, unknown>> = {};
  for (const file of files) {
    const id = basename(file, ".json");
    const game = JSON.parse(await readFile(join(GAMES_DIR, file), "utf8")) as Record<string, unknown>;
    // The editor's schema link only makes sense in the game's own file
    delete game.$schema;
    if (game.id !== id)
      throw new Error(`${GAMES_DIR}/${file}: id is "${String(game.id)}", but the file name says "${id}"`);
    games[id] = game;
  }
  const repository = { $schema: "./schemas/game-repository-schema.json", games };
  const config = await resolveConfig(REPOSITORY_FILE);
  await writeFile(REPOSITORY_FILE, await format(JSON.stringify(repository), { ...config, filepath: REPOSITORY_FILE }));
  console.log(`Merged ${files.length} games from ${GAMES_DIR} into ${REPOSITORY_FILE}.`);
}

main().catch((error: unknown) => {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
