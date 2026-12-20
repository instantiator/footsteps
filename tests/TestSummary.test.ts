import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  messageGroup,
  playwrightResults,
  readConsoleLines,
  summaryMarkdown,
  vitestResults,
} from "../scripts/test-summary.ts";

/** A Playwright spec with one test whose attempts took the given times and ended in the given statuses. */
const spec = (title: string, status: string, attempts: [number, string][]) => ({
  title,
  file: "a.spec.ts",
  tests: [{ status, results: attempts.map(([duration, result]) => ({ duration, status: result })) }],
});

const PLAYWRIGHT = {
  stats: { duration: 90_000, expected: 2, unexpected: 1, flaky: 1, skipped: 1 },
  suites: [
    {
      title: "a.spec.ts",
      specs: [spec("passes", "expected", [[1000, "passed"]])],
      suites: [
        {
          title: "nested",
          specs: [
            spec("passes slowly", "expected", [[5000, "passed"]]),
            spec("fails", "unexpected", [[2000, "failed"]]),
            spec("is flaky", "flaky", [
              [3000, "failed"],
              [4000, "passed"],
            ]),
            spec("is skipped", "skipped", []),
          ],
        },
      ],
    },
  ],
};

const VITEST = {
  startTime: 1000,
  testResults: [
    {
      endTime: 4000,
      assertionResults: [
        { fullName: "A passes", status: "passed", duration: 10 },
        { fullName: "A fails", status: "failed", duration: 30 },
        { fullName: "A skips", status: "pending", duration: null },
        { fullName: "A later", status: "todo" },
      ],
    },
    { endTime: 6000, assertionResults: [{ fullName: "B passes", status: "passed", duration: 20 }] },
  ],
};

describe("test summary", () => {
  it("counts every Playwright state, flaky apart from passed, and sums a test's attempts", () => {
    const run = playwrightResults(PLAYWRIGHT);

    expect(run.states).toEqual([
      ["passed", 2],
      ["failed", 1],
      ["flaky (passed on retry)", 1],
      ["skipped", 1],
      ["interrupted", 0],
    ]);
    expect(run.tests).toContainEqual({ name: "a.spec.ts › is flaky", ms: 7000 });
    expect(run.tests).toHaveLength(4);
  });

  it("counts vitest's states and times the run from its start to the last file's end", () => {
    const run = vitestResults(VITEST);

    expect(run.states).toEqual([
      ["passed", 2],
      ["failed", 1],
      ["skipped", 1],
      ["todo", 1],
    ]);
    expect(run.durationMs).toBe(5000);
    expect(run.tests.map((test) => test.ms)).toEqual([10, 30, 20]);
  });

  it("reports the longest, average and shortest test", () => {
    const markdown = summaryMarkdown(playwrightResults(PLAYWRIGHT), []);

    expect(markdown).toContain("| total runtime | 90.0 s |");
    expect(markdown).toContain("| longest test | 7.0 s: a.spec.ts › is flaky |");
    expect(markdown).toContain("| average test | 3.8 s |");
    expect(markdown).toContain("| shortest test | 1.0 s: a.spec.ts › passes |");
  });

  it("totals the warnings and errors from every console file, and groups repeats of one message", () => {
    const dir = mkdtempSync(join(tmpdir(), "test-summary-"));
    try {
      const line = (type: string, text: string) => JSON.stringify({ spec: "a", title: "t", type, text });
      const stageLink = (id: string) =>
        `overview:game-overview-stages › rules[0].on.target: "#stage-link-${id}" matches nothing in the scene`;
      writeFileSync(
        join(dir, "worker-0.jsonl"),
        [line("warning", stageLink("rings")), line("debug", "[vite] connecting..."), line("error", "boom")].join("\n"),
      );
      writeFileSync(join(dir, "worker-1.jsonl"), `${line("warning", stageLink("sliding-things"))}\n`);
      writeFileSync(join(dir, "notes.txt"), "not console output");

      const markdown = summaryMarkdown(playwrightResults(PLAYWRIGHT), readConsoleLines(dir));

      expect(markdown).toContain("| warnings | 2 |");
      expect(markdown).toContain("| errors | 1 |");
      expect(markdown).toContain(`| 2 | warning | ${messageGroup(stageLink("rings"))} |`);
      expect(markdown).not.toContain("connecting");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("folds the parts of a message that vary between occurrences", () => {
    expect(messageGroup('rules[12] "#a-b" at http://localhost:5180/x.js?v=1 #stone')).toBe('rules[N] "…" at <url> #…');
  });

  it("prints zeros and dashes for an empty run, with no console folder", () => {
    const markdown = summaryMarkdown(
      vitestResults({ startTime: 0, testResults: [] }),
      readConsoleLines("/no/such/folder"),
    );

    expect(markdown).not.toContain("NaN");
    expect(markdown).toContain("| warnings | 0 |");
    expect(markdown).toContain("| longest test | – |");
    expect(markdown).not.toContain("Most frequent");
  });
});
