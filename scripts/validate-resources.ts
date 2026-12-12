import { createHash } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { compileGameRules } from "../src/components/core/logic/GameRuleCompile.ts";
import type { GameData } from "../src/entities/data/GameData";
import type { GameRepository } from "../src/entities/GameRepository";
import { checkGame, type CheckOptions, type CheckResult, type FileExists, type UrlRequest } from "./resource-checks.ts";
import { checkRepository } from "./repository-checks.ts";
import { schemaProblems } from "./validate-schema.ts";

// The rule compile is the app's own code, so the script needs scripts/resolve-ts.ts to import it
const USAGE = `Usage:
  node --import ./scripts/resolve-ts.ts scripts/validate-resources.ts game <game.json> [--site-root <dir>] [--repository-root <dir>] [--skip-urls]
  node --import ./scripts/resolve-ts.ts scripts/validate-resources.ts repository <repository.json> [--site-root <dir>] [--repository-root <dir>] [--skip-urls]`;

type Mode = "game" | "repository";

interface Args {
  mode: Mode;
  file: string;
  siteRoot: string;
  repositoryRoot: string;
  skipUrls: boolean;
}

/** True when the value names one of the two modes. */
const isMode = (value: string | undefined): value is Mode => value === "game" || value === "repository";

/**
 * Parses the options after the mode and file. `local` targets resolve against the site root;
 * `relative` ones against the directory of the file the game is in.
 */
function parseOptions(args: string[], file: string): Omit<Args, "mode" | "file"> {
  let siteRoot: string | undefined;
  let repositoryRoot: string | undefined;
  let skipUrls = false;

  for (let index = 0; index < args.length; index += 1) {
    const option = args[index];
    const value = args[index + 1];
    if (option === "--skip-urls") {
      skipUrls = true;
      continue;
    }
    if (option !== "--site-root" && option !== "--repository-root") throw new Error(`unknown option: ${option}`);
    if (value === undefined) throw new Error(`${option} needs a directory`);
    if (option === "--site-root") siteRoot = value;
    else repositoryRoot = value;
    index += 1;
  }

  const resolvedSiteRoot = resolve(siteRoot ?? "public");
  return {
    siteRoot: resolvedSiteRoot,
    repositoryRoot: resolve(repositoryRoot ?? dirname(resolve(file))),
    skipUrls,
  };
}

/** Reads the command line. Throws with a message when it is malformed. */
function parseArgs(argv: string[]): Args {
  const [mode, file, ...rest] = argv;
  if (!isMode(mode)) throw new Error("expected a mode: game or repository");
  if (file === undefined) throw new Error("expected the path to a data file");
  return { mode, file, ...parseOptions(rest, file) };
}

/** Reads and parses a JSON data file. */
async function readJson(file: string): Promise<unknown> {
  const text = await readFile(file, "utf8");
  try {
    return JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`could not parse ${file}: ${reason}`, { cause: error });
  }
}

/**
 * Narrows parsed JSON to a repository. The schema check that runs before this one
 * guarantees the rest of the shape, so only the top-level field is tested here.
 */
const isRepository = (value: unknown): value is GameRepository =>
  typeof value === "object" && value !== null && "games" in value;

/** Narrows parsed JSON to a game, for the same reason as {@link isRepository}. */
const isGame = (value: unknown): value is GameData => typeof value === "object" && value !== null && "stages" in value;

/** True when the path is a readable file. */
const fileExists: FileExists = async (path) => {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
};

/** Requests a URL, stopping the body as soon as the headers arrive. */
const request: UrlRequest = async (url) => {
  const response = await fetch(url, {
    headers: { Range: "bytes=0-0" },
    redirect: "follow",
    signal: AbortSignal.timeout(10_000),
  });
  await response.body?.cancel();
  return { ok: response.ok, status: response.status, statusText: response.statusText };
};

/** The rule compile's error for a game that wouldn't load, as the game finds it when it loads. */
const ruleProblems = (game: GameData): string[] => {
  try {
    compileGameRules(game);
    return [];
  } catch (error) {
    return [`won't load: ${error instanceof Error ? error.message : String(error)}`];
  }
};

/** The schema a referenced game's file must match. */
const GAME_SCHEMA = "public/schemas/game-data-schema.json";

/** Reads a referenced game's file, returning the game, or why it can't be one: bad JSON, or the schema's errors. */
const loadGame = async (path: string): Promise<GameData | string> => {
  let data: unknown;
  try {
    data = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    return `could not parse: ${error instanceof Error ? error.message : String(error)}`;
  }
  const invalid = await schemaProblems(GAME_SCHEMA, data);
  if (invalid !== undefined) return invalid;
  return isGame(data) ? data : "is not a game";
};

/** "1 problem", "2 problems". */
const count = (value: number, noun: string): string => `${value} ${noun}${value === 1 ? "" : "s"}`;

/** Prints every problem, then a summary of what was examined. */
function report(result: CheckResult, options: CheckOptions): void {
  result.problems.forEach((problem) => console.error(`${problem.path}: ${problem.message}`));
  // In GitHub Actions, warnings are also annotations, so they show on the run's summary rather than only in its log
  const annotate = process.env.GITHUB_ACTIONS === "true";
  result.warnings.forEach((warning) => {
    console.warn(`${warning.path}: warning: ${warning.message}`);
    if (annotate) console.log(`::warning title=Game data::${warning.path}: ${warning.message}`);
  });

  const { files, urls, names } = result.checked;
  const examined = [count(files, "file target"), count(urls, "URL"), count(names, "resource name")].join(", ");
  const skipped = options.skipUrls ? " (URL checks skipped)" : "";
  const warnings = result.warnings.length > 0 ? ` and ${count(result.warnings.length, "warning")}` : "";
  console.log(`${count(result.problems.length, "problem")}${warnings} found (examined ${examined})${skipped}.`);
}

async function main(): Promise<number> {
  const args = parseArgs(process.argv.slice(2));
  const options: CheckOptions = {
    siteRoot: args.siteRoot,
    repositoryRoot: args.repositoryRoot,
    skipUrls: args.skipUrls,
    fileExists,
    request,
    readText: (path) => readFile(path, "utf8"),
    hashFile: async (path) =>
      createHash("sha256")
        .update(await readFile(path))
        .digest("hex"),
    loadGame,
    gameProblems: ruleProblems,
  };

  const data = await readJson(args.file);
  const checked =
    args.mode === "repository"
      ? await checkRepository(isData(data, isRepository, args.file), options)
      : await checkGame(isData(data, isGame, args.file), options);

  report(checked, options);
  return checked.problems.length === 0 ? 0 : 1;
}

/** Returns the data narrowed by a guard, or throws saying the file is the wrong kind. */
function isData<T>(value: unknown, guard: (candidate: unknown) => candidate is T, file: string): T {
  if (!guard(value)) throw new Error(`${file} does not hold the expected data; check it against its schema first`);
  return value;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    console.error(USAGE);
    process.exitCode = 2;
  });
