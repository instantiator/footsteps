import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { format, resolveConfig } from "prettier";
import type { GameData } from "../src/entities/data/GameData";
import { isGameReference, type GameRepository } from "../src/entities/GameRepository.ts";
import { cachedResourceNames } from "../src/components/core/logic/NamedResets.ts";
import { resolveTargetOnDisk } from "./resource-checks.ts";

/** Where `local` and `relative` targets resolve. */
interface Roots {
  siteRoot: string;
  repositoryRoot: string;
}

/** SHA-256 of a file, in hex. */
const sha256Of = async (path: string): Promise<string> =>
  createHash("sha256")
    .update(await readFile(path))
    .digest("hex");

/** Sets the checksum of each file the game caches, returning how many changed. */
async function updateGame(id: string, game: GameData, roots: Roots): Promise<number> {
  let changed = 0;
  for (const name of cachedResourceNames(game)) {
    const definition = game.resources?.[name];
    if (definition === undefined || definition.type === "url") continue;
    const resolved = resolveTargetOnDisk(definition.type, definition.target, roots);
    if ("problem" in resolved) throw new Error(`games.${id}.resources.${name}: ${resolved.problem}`);
    const sha256 = await sha256Of(resolved.path);
    if (definition.sha256 === sha256) continue;
    definition.sha256 = sha256;
    changed += 1;
    console.log(`games.${id}.resources.${name}: ${sha256}`);
  }
  return changed;
}

/** The site's own games, one file each, merged into its repository by scripts/merge-games.ts. */
const GAMES_DIR = "public/games";

/** Writes JSON back in the project's Prettier style, so only the changed values show in a diff. */
async function writeJson(file: string, data: unknown): Promise<void> {
  const config = await resolveConfig(file);
  await writeFile(file, await format(JSON.stringify(data), { ...config, filepath: file }));
}

/** Updates every game in a repository file, returning how many checksums changed. */
async function updateRepository(file: string, siteRoot: string): Promise<number> {
  const repository = JSON.parse(await readFile(file, "utf8")) as GameRepository;
  const roots = { siteRoot, repositoryRoot: dirname(resolve(file)) };
  let changed = 0;
  for (const [id, game] of Object.entries(repository.games))
    if (!isGameReference(game)) changed += await updateGame(id, game, roots);
  if (changed > 0) await writeJson(file, repository);
  return changed;
}

/** Updates each of the site's game files, whose relative targets resolve against the site's repository. */
async function updateSiteGames(siteRoot: string): Promise<number> {
  const roots = { siteRoot, repositoryRoot: resolve("public") };
  let changed = 0;
  for (const name of (await readdir(GAMES_DIR)).filter((entry) => entry.endsWith(".json"))) {
    const file = join(GAMES_DIR, name);
    const game = JSON.parse(await readFile(file, "utf8")) as GameData;
    const gameChanged = await updateGame(basename(name, ".json"), game, roots);
    if (gameChanged > 0) await writeJson(file, game);
    changed += gameChanged;
  }
  return changed;
}

/**
 * Writes the `sha256` of every local or relative resource a scene caches (`requiredResources`, `cachedResources`),
 * so players' browsers fetch a cached file again when it changes. With no repository file, updates the site's own
 * game files in public/games.
 * Usage: node scripts/resource-checksums.ts [repository.json] [--site-root <dir>]
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const siteFlag = args.indexOf("--site-root");
  const siteRoot = resolve(siteFlag >= 0 ? args[siteFlag + 1] : "public");
  const file = args.find((arg, index) => !arg.startsWith("--") && index !== siteFlag + 1);

  const changed = file ? await updateRepository(file, siteRoot) : await updateSiteGames(siteRoot);
  if (changed === 0) return console.log("All checksums are up to date.");
  console.log(`Updated ${changed} checksum${changed === 1 ? "" : "s"} in ${file ?? GAMES_DIR}.`);
  if (!file) console.log("Run node scripts/merge-games.ts (or any npm script) to update public/game-repository.json.");
}

main().catch((error: unknown) => {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
