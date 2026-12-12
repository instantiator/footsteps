// Checks that follow a repository's games: inline ones directly, referenced ones to their files
import { dirname } from "node:path";
import { isGameReference, type GameReference, type GameRepository } from "../src/entities/GameRepository.ts";
import {
  createChecker,
  requestUrl,
  resolveTargetOnDisk,
  urlProblem,
  type CheckOptions,
  type CheckResult,
} from "./resource-checks.ts";

/** A result with nothing found and nothing examined. */
const emptyResult = (): CheckResult => ({ problems: [], warnings: [], checked: { files: 0, urls: 0, names: 0 } });

/** Adds one result's findings and counts to another. */
const addResult = (into: CheckResult, from: CheckResult): void => {
  into.problems.push(...from.problems);
  into.warnings.push(...from.warnings);
  into.checked.files += from.checked.files;
  into.checked.urls += from.checked.urls;
  into.checked.names += from.checked.names;
};

/**
 * Checks a referenced game: a url one only for answering; a relative one for its file, then, if it can be read, the
 * game itself, with its own relative targets resolved against its file's directory.
 */
async function checkReference(reference: GameReference, prefix: string, options: CheckOptions): Promise<CheckResult> {
  const result = emptyResult();
  const path = `${prefix}.target`;
  if (reference.type === "url") {
    result.checked.urls = 1;
    const invalid = urlProblem(reference.target);
    const { problem, warning } =
      invalid !== undefined || options.skipUrls ? { problem: invalid } : await requestUrl(reference.target, options);
    if (problem !== undefined) result.problems.push({ path, message: problem });
    if (warning !== undefined) result.warnings.push({ path, message: warning });
    return result;
  }

  result.checked.files = 1;
  const resolved = resolveTargetOnDisk("relative", reference.target, options);
  if ("problem" in resolved) return { ...result, problems: [{ path, message: resolved.problem }] };
  if (!(await options.fileExists(resolved.path)))
    return { ...result, problems: [{ path, message: `file not found: ${resolved.path}` }] };
  if (options.loadGame === undefined) return result;

  const game = await options.loadGame(resolved.path);
  if (typeof game === "string") return { ...result, problems: [{ path, message: `${resolved.path}: ${game}` }] };
  const checkGameFile = createChecker({ ...options, repositoryRoot: dirname(resolved.path) });
  addResult(result, await checkGameFile(game, `${prefix} (${reference.target})`));
  return result;
}

/** Checks every game in a repository, inline or referenced, prefixing each path with its game id. */
export async function checkRepository(repository: GameRepository, options: CheckOptions): Promise<CheckResult> {
  const checkOne = createChecker(options);
  const result = emptyResult();
  for (const [id, entry] of Object.entries(repository.games)) {
    const prefix = `games.${id}`;
    addResult(
      result,
      isGameReference(entry) ? await checkReference(entry, prefix, options) : await checkOne(entry, prefix),
    );
  }
  return result;
}
