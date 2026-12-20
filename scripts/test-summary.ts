import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Summarises a test run as GitHub-flavoured Markdown, for a CI job's summary page: how many tests ended in each state,
 * the warnings and errors the console printed, timings, and the most frequent console messages.
 */
const USAGE =
  "Usage: node scripts/test-summary.ts (--vitest <results.json> | --playwright <results.json>) [--console <dir>]";

/** A run's results, whichever runner made them. */
export interface RunResults {
  title: string;
  states: [state: string, count: number][];
  durationMs: number;
  tests: { name: string; ms: number }[];
}

/** A console line recorded by `tests/setup.ts` or `tests/browser/fixtures/test.ts`. */
interface ConsoleLine {
  type: string;
  text: string;
}

interface VitestJson {
  startTime: number;
  testResults: {
    endTime: number;
    assertionResults: { fullName: string; status: string; duration?: number | null }[];
  }[];
}

/** Reads vitest's `json` reporter output. Its states are jest's: passed, failed, pending (skipped) and todo. */
export function vitestResults(json: VitestJson): RunResults {
  const results = json.testResults.flatMap((file) => file.assertionResults);
  const count = (status: string) => results.filter((result) => result.status === status).length;
  const ended = Math.max(json.startTime, ...json.testResults.map((file) => file.endTime));
  return {
    title: "Unit tests",
    states: [
      ["passed", count("passed")],
      ["failed", count("failed")],
      ["skipped", count("pending") + count("skipped")],
      ["todo", count("todo")],
    ],
    durationMs: ended - json.startTime,
    tests: results
      .filter((result) => result.status === "passed" || result.status === "failed")
      .map((result) => ({ name: result.fullName, ms: result.duration ?? 0 })),
  };
}

interface PlaywrightSuite {
  title: string;
  specs?: {
    title: string;
    file: string;
    tests: { status: string; results: { duration: number; status: string }[] }[];
  }[];
  suites?: PlaywrightSuite[];
}

interface PlaywrightJson {
  stats: { duration: number; expected: number; unexpected: number; flaky: number; skipped: number };
  suites: PlaywrightSuite[];
}

/** Every spec in a Playwright suite tree, with its file and title. */
const playwrightSpecs = (suites: PlaywrightSuite[] = []): NonNullable<PlaywrightSuite["specs"]> =>
  suites.flatMap((suite) => [...(suite.specs ?? []), ...playwrightSpecs(suite.suites)]);

/**
 * Reads Playwright's `json` reporter output. A flaky test passed on a retry, so it is counted apart from the passes.
 * A test's duration is the sum of its attempts, as retries cost the run time too.
 */
export function playwrightResults(json: PlaywrightJson): RunResults {
  const tests = playwrightSpecs(json.suites).flatMap((spec) =>
    spec.tests.map((test) => ({ name: `${spec.file} › ${spec.title}`, ...test })),
  );
  const interrupted = tests.filter((test) => test.results.at(-1)?.status === "interrupted").length;
  return {
    title: "Browser tests",
    states: [
      ["passed", json.stats.expected],
      ["failed", json.stats.unexpected],
      ["flaky (passed on retry)", json.stats.flaky],
      ["skipped", json.stats.skipped],
      ["interrupted", interrupted],
    ],
    durationMs: json.stats.duration,
    tests: tests
      .filter((test) => test.status !== "skipped")
      .map((test) => ({ name: test.name, ms: test.results.reduce((sum, result) => sum + result.duration, 0) })),
  };
}

/** Every console line in a folder of `.jsonl` files; none if there is no folder, as a quiet run writes nothing. */
export function readConsoleLines(dir: string): ConsoleLine[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => file.endsWith(".jsonl"))
    .flatMap((file) => readFileSync(join(dir, file), "utf8").split("\n"))
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line) as ConsoleLine);
}

const isWarning = (line: ConsoleLine) => line.type === "warning" || line.type === "warn";
const isError = (line: ConsoleLine) => line.type === "error" || line.type === "pageerror";

/**
 * A message with the parts that vary between occurrences (URLs, quoted values, `#ids`, numbers) replaced, so the
 * repeats of one problem count together.
 */
export const messageGroup = (text: string) =>
  text
    .replace(/\s+/g, " ")
    .replace(/https?:\/\/\S+/g, "<url>")
    .replace(/"[^"]*"/g, '"…"')
    .replace(/#[\w-]+/g, "#…")
    .replace(/\d+/g, "N")
    .slice(0, 160);

const seconds = (ms: number) => (ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`);
const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/`/g, "'");

/** The Markdown summary of a run and the console lines it printed. */
export function summaryMarkdown(run: RunResults, lines: ConsoleLine[]): string {
  const problems = lines.filter((line) => isWarning(line) || isError(line));
  const sorted = [...run.tests].sort((a, b) => b.ms - a.ms);
  const [longest, shortest] = [sorted.at(0), sorted.at(-1)];
  const average = sorted.length > 0 ? sorted.reduce((sum, test) => sum + test.ms, 0) / sorted.length : undefined;
  const timed = (test?: { name: string; ms: number }) => (test ? `${seconds(test.ms)}: ${cell(test.name)}` : "–");

  const groups = new Map<string, { type: string; count: number }>();
  for (const line of problems) {
    const type = isWarning(line) ? "warning" : "error";
    const key = `${type} ${messageGroup(line.text)}`;
    groups.set(key, { type, count: (groups.get(key)?.count ?? 0) + 1 });
  }
  const frequent = [...groups.entries()].sort(([, a], [, b]) => b.count - a.count).slice(0, 10);

  return [
    `## ${run.title}`,
    "",
    "| State | Tests |",
    "| --- | --: |",
    ...run.states.map(([state, count]) => `| ${state} | ${count} |`),
    "",
    "| Console | Messages |",
    "| --- | --: |",
    `| warnings | ${problems.filter(isWarning).length} |`,
    `| errors | ${problems.filter(isError).length} |`,
    "",
    "| Timing | |",
    "| --- | --- |",
    `| total runtime | ${seconds(run.durationMs)} |`,
    `| longest test | ${timed(longest)} |`,
    `| average test | ${average === undefined ? "–" : seconds(average)} |`,
    `| shortest test | ${timed(shortest)} |`,
    ...(frequent.length === 0
      ? []
      : [
          "",
          "### Most frequent console warnings and errors",
          "",
          "| Count | Type | Message |",
          "| --: | --- | --- |",
          ...frequent.map(([key, { type, count }]) => `| ${count} | ${type} | ${cell(key.slice(type.length + 1))} |`),
        ]),
    "",
  ].join("\n");
}

function main(): void {
  const args = process.argv.slice(2);
  const option = (name: string) => {
    const index = args.indexOf(name);
    return index === -1 ? undefined : args[index + 1];
  };
  const vitest = option("--vitest");
  const playwright = option("--playwright");
  const file = vitest ?? playwright;
  if (!file) throw new Error("a results file is needed");

  const json = JSON.parse(readFileSync(file, "utf8"));
  const run = vitest ? vitestResults(json) : playwrightResults(json);
  const consoleDir = option("--console");
  process.stdout.write(summaryMarkdown(run, consoleDir ? readConsoleLines(consoleDir) : []));
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
    console.error(USAGE);
    process.exitCode = 2;
  }
}
