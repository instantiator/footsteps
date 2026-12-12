import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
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

/** Writes JSON back in the project's Prettier style. */
async function writeJson(file: string, data: unknown): Promise<void> {
  const config = await resolveConfig(file);
  await writeFile(file, await format(JSON.stringify(data), { ...config, filepath: file }));
}

/** Updates a referenced game's own file, whose relative targets resolve beside it, returning how many changed. */
async function updateGameFile(id: string, file: string, siteRoot: string): Promise<number> {
  const game = JSON.parse(await readFile(file, "utf8")) as GameData;
  const changed = await updateGame(id, game, { siteRoot, repositoryRoot: dirname(file) });
  if (changed > 0) await writeJson(file, game);
  return changed;
}

/**
 * Updates every game in a repository file, returning how many checksums changed: inline games in the repository, and
 * relative references in their own files. Games referenced by URL aren't on this disk, so are left alone.
 */
async function updateRepository(file: string, siteRoot: string): Promise<number> {
  const repository = JSON.parse(await readFile(file, "utf8")) as GameRepository;
  const roots = { siteRoot, repositoryRoot: dirname(resolve(file)) };
  let changed = 0;
  let inlineChanged = 0;
  for (const [id, entry] of Object.entries(repository.games)) {
    if (!isGameReference(entry)) inlineChanged += await updateGame(id, entry, roots);
    else if (entry.type === "relative") {
      const resolved = resolveTargetOnDisk("relative", entry.target, roots);
      if ("problem" in resolved) throw new Error(`games.${id}.target: ${resolved.problem}`);
      changed += await updateGameFile(id, resolved.path, siteRoot);
    } else console.log(`games.${id}: skipped, as its file is at a URL (${entry.target})`);
  }
  if (inlineChanged > 0) await writeJson(file, repository);
  return changed + inlineChanged;
}

/**
 * Writes the `sha256` of every local or relative resource a scene caches (`requiredResources`, `cachedResources`),
 * so players' browsers fetch a cached file again when it changes.
 * Usage: node scripts/resource-checksums.ts [repository.json] [--site-root <dir>]
 */
async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const siteFlag = args.indexOf("--site-root");
  const siteRoot = resolve(siteFlag >= 0 ? args[siteFlag + 1] : "public");
  const file =
    args.find((arg, index) => !arg.startsWith("--") && index !== siteFlag + 1) ?? "public/game-repository.json";

  const changed = await updateRepository(file, siteRoot);
  if (changed === 0) return console.log("All checksums are up to date.");
  console.log(`Updated ${changed} checksum${changed === 1 ? "" : "s"} in ${file} and the game files it references.`);
}

main().catch((error: unknown) => {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
