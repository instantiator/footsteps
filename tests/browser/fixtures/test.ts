import fs from "node:fs";
import path from "node:path";
import { test as base, type ConsoleMessage, type WebError } from "@playwright/test";

export { expect } from "@playwright/test";

/** One message the browser console printed during a test, or an error the page didn't catch (`type: "pageerror"`). */
export interface ConsoleEntry {
  spec: string;
  title: string;
  type: string;
  text: string;
  /** The script position for a console message, or the stack of an uncaught error. */
  location?: string;
}

/** The folder, under Playwright's output folder, where each worker appends its tests' console output as JSON lines. */
export const CONSOLE_FOLDER = "browser-console";

const isProblem = (entry: ConsoleEntry) => ["warning", "error", "pageerror"].includes(entry.type);

/**
 * Playwright's `test`, recording everything the browser console prints in every test, so a run's warnings and errors
 * can be counted and reviewed. Specs import `test` from here (ESLint enforces it). It listens on the context, so pages
 * a test opens itself are covered too. Playwright empties its output folder at the start of a run, so the files hold
 * one run. A failed test also gets its warnings and errors attached.
 */
export const test = base.extend<{ consoleLog: ConsoleEntry[] }>({
  consoleLog: [
    async ({ context }, use, testInfo) => {
      const entries: ConsoleEntry[] = [];
      const spec = path.basename(testInfo.file);
      const title = testInfo.titlePath.slice(1).join(" › ");
      const onConsole = (message: ConsoleMessage) => {
        const { url, lineNumber } = message.location();
        entries.push({
          spec,
          title,
          type: message.type(),
          text: message.text(),
          location: url ? `${url}:${lineNumber}` : undefined,
        });
      };
      const onError = (webError: WebError) => {
        const error = webError.error();
        entries.push({ spec, title, type: "pageerror", text: error.message, location: error.stack });
      };
      context.on("console", onConsole);
      context.on("weberror", onError);
      await use(entries);
      context.off("console", onConsole);
      context.off("weberror", onError);

      if (entries.length === 0) return;
      const folder = path.join(testInfo.project.outputDir, CONSOLE_FOLDER);
      fs.mkdirSync(folder, { recursive: true });
      const lines = entries.map((entry) => `${JSON.stringify(entry)}\n`).join("");
      fs.appendFileSync(path.join(folder, `worker-${testInfo.parallelIndex}.jsonl`), lines);

      const problems = entries.filter(isProblem);
      if (testInfo.status !== testInfo.expectedStatus && problems.length > 0) {
        const body = problems.map((entry) => `[${entry.type}] ${entry.text}`).join("\n");
        await testInfo.attach("browser console", { body, contentType: "text/plain" });
      }
    },
    { auto: true },
  ],
});
