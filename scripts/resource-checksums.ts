import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { format, resolveConfig } from "prettier";
import type { GameData } from "../src/entities/data/GameData";
import type { GameRepository } from "../src/entities/GameRepository";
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
  const roots = { siteRoot, repositoryRoot: dirname(resolve(file)) };

  const repository = JSON.parse(await readFile(file, "utf8")) as GameRepository;
  let changed = 0;
  for (const [id, game] of Object.entries(repository.games)) changed += await updateGame(id, game, roots);
  if (changed === 0) return console.log("All checksums are up to date.");
  const config = await resolveConfig(file);
  await writeFile(file, await format(JSON.stringify(repository), { ...config, filepath: file }));
  console.log(`Updated ${changed} checksum${changed === 1 ? "" : "s"} in ${file}.`);
}

main().catch((error: unknown) => {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
