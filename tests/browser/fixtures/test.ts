import fs from "node:fs";
import path from "node:path";
import { expect, test as base, type ConsoleMessage, type Page, type WebError } from "@playwright/test";
import { installReactCommitCounter } from "./reactCommits";

export { expect };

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

declare global {
  interface Window {
    /**
     * A canvas's pixels, read from a copy made for reading. Reading the app's own canvas again and again would keep it
     * on the GPU and read it back slowly each time, which the browser warns about.
     */
    __readPixels: (canvas: HTMLCanvasElement) => Uint8ClampedArray;
  }
}

/**
 * Pauses a page's installed fake clock, so from here only the test moves time. It pauses a second ahead: the clock
 * runs on while the page is asked its time, and pausing in the past is an error (it took over 10 ms on CI). Then it runs
 * a few frames, so what the jump ahead changed is drawn before the test reads it (a timer once read a second stale).
 */
export const pauseClock = async (page: Page) => {
  await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);
  await page.clock.runFor(100);
};

const isProblem = (entry: ConsoleEntry) => ["warning", "error", "pageerror"].includes(entry.type);

/**
 * Playwright's `test`, recording everything the browser console prints in every test, so a run's warnings and errors
 * can be counted and reviewed. Specs import `test` from here (ESLint enforces it). It listens on the context, so pages
 * a test opens itself are covered too. Playwright empties its output folder at the start of a run, so the files hold
 * one run. A failed test also gets its warnings and errors attached.
 */
export const test = base.extend<{
  consoleLog: ConsoleEntry[];
  expectConsole: (...patterns: RegExp[]) => void;
  grantWakeLock: void;
  readPixels: void;
}>({
  readPixels: [
    async ({ context }, use) => {
      await context.addInitScript(() => {
        window.__readPixels = (canvas) => {
          const copy = document.createElement("canvas");
          [copy.width, copy.height] = [canvas.width, canvas.height];
          const context = copy.getContext("2d", { willReadFrequently: true })!;
          context.drawImage(canvas, 0, 0);
          return context.getImageData(0, 0, copy.width, copy.height).data;
        };
      });
      await use();
    },
    { auto: true },
  ],
  // Headless Chromium refuses wake locks, so each game screen warned. Granted here, as a browser that allows it would,
  // so the app's own code runs unchanged; a test of a refusal stubs its own over this one.
  grantWakeLock: [
    async ({ context }, use) => {
      await context.addInitScript(() => {
        class Sentinel extends EventTarget {
          readonly type = "screen";
          released = false;
          onrelease = null;
          async release() {
            if (this.released) return;
            this.released = true;
            this.dispatchEvent(new Event("release"));
          }
        }
        Object.defineProperty(navigator, "wakeLock", {
          configurable: true,
          value: { request: async () => new Sentinel() },
        });
      });
      await use();
    },
    { auto: true },
  ],
  // Every page is server rendered: a click or a file chosen before React has hydrated it is lost, so `goto` waits
  page: [
    async ({ page }, use) => {
      await installReactCommitCounter(page);
      const goto = page.goto.bind(page);
      page.goto = async (...args) => {
        const response = await goto(...args);
        await expect.poll(() => page.evaluate(() => window.__reactCommits), { timeout: 30_000 }).toBeGreaterThan(0);
        return response;
      };
      await use(page);
    },
    { scope: "test" },
  ],
  /*
   * Declares the console messages a test provokes on purpose. Teardown fails the test if one never appeared, or if it
   * printed a warning or error it didn't declare, as `tests/setup.ts` does for unit tests.
   */
  expectConsole: [
    async ({ consoleLog }, use) => {
      const declared: RegExp[] = [];
      await use((...patterns) => declared.push(...patterns));
      const missing = declared.filter((pattern) => !consoleLog.some(({ text }) => pattern.test(text)));
      expect(missing, "console messages the test declared, which never appeared").toEqual([]);
      const unexpected = consoleLog
        .filter((entry) => isProblem(entry) && !declared.some((pattern) => pattern.test(entry.text)))
        .map(({ type, text }) => `console.${type}: ${text}`);
      if (unexpected.length > 0) throw new Error(`Unexpected console output:\n${unexpected.join("\n")}`);
    },
    { auto: true },
  ],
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
