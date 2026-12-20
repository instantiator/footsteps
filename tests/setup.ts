import "@testing-library/jest-dom/vitest";
import nodeConsole from "node:console";
import { appendFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";
import { format } from "node:util";
import { beforeAll, beforeEach, afterEach, afterAll, expect, vi } from "vitest";
import { server } from "./mocks/server";
import { setReducedMotion } from "./helpers/motion";

/** A probed easing's effect in jsdom, which has no Web Animations timing: its progress is linear. */
class LinearKeyframeEffect {
  time = 0;
  getComputedTiming = () => ({ progress: this.time / 1000 });
}

/** An animation that only moves its effect's time, for easings probed in jsdom. */
class TimeOnlyAnimation {
  effect: LinearKeyframeEffect;
  constructor(effect: LinearKeyframeEffect) {
    this.effect = effect;
  }
  set currentTime(ms: number) {
    this.effect.time = ms;
  }
}

if (!("KeyframeEffect" in globalThis)) {
  Object.assign(globalThis, { KeyframeEffect: LinearKeyframeEffect, Animation: TimeOnlyAnimation });
}

/** jsdom has no OffscreenCanvas; a detached canvas of the size draws the same, through @napi-rs/canvas. */
class DetachedCanvas {
  constructor(width: number, height: number) {
    return Object.assign(document.createElement("canvas"), { width, height });
  }
}

if (!("OffscreenCanvas" in globalThis)) {
  Object.assign(globalThis, { OffscreenCanvas: DetachedCanvas });
}

// A browser draws nothing from a video with no frame yet, and jsdom's videos never have one, but its canvas throws
const context2D = typeof document === "undefined" ? null : document.createElement("canvas").getContext("2d");
if (context2D) {
  const prototype: CanvasRenderingContext2D = Object.getPrototypeOf(context2D);
  const drawImage = prototype.drawImage;
  Object.defineProperty(prototype, "drawImage", {
    value: function (this: CanvasRenderingContext2D, ...args: unknown[]) {
      if (!(args[0] instanceof HTMLVideoElement)) Reflect.apply(drawImage, this, args);
    },
  });
}

beforeAll(() => server.listen());
beforeEach(() => {
  setReducedMotion(true);
  localStorage.clear();
  sessionStorage.clear();
  // Forgets where the pointer was, so a scene in one test doesn't enter what a pointer in another rested on
  window.dispatchEvent(new MouseEvent("pointerout", { relatedTarget: null }));
});
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

/** Errors and warnings logged since the last check that no test expected. */
const unexpected: string[] = [];
/** Every error and warning this file logged, expected or not, as JSON lines for the run's summary (scripts/test-summary.ts). */
const recorded: string[] = [];
/** Where each test process appends what its files logged; tests/globalSetup.ts empties it as a run starts. */
const UNIT_CONSOLE_FOLDER = "test-results/unit-console";
// The test's console, and Node's own, where jsdom reports what it can't do (eg. "Not implemented")
for (const target of [console, nodeConsole]) {
  for (const level of ["error", "warn"] as const) {
    const original = target[level];
    target[level] = (...args: unknown[]) => {
      // A test that spies on the console expects what it logs, and asserts it
      if (!vi.isMockFunction(console[level])) unexpected.push(`console.${level}: ${format(...args)}`);
      const { testPath = "", currentTestName = "" } = expect.getState();
      const type = level === "warn" ? "warning" : "error";
      recorded.push(
        JSON.stringify({ spec: relative(".", testPath), title: currentTestName, type, text: format(...args) }),
      );
      original(...args);
    };
  }
}

/** Fails the test (or, after the last, the file) that logged an error or warning it didn't expect. */
const expectNothingUnexpected = () => {
  const logged = unexpected.splice(0);
  if (logged.length > 0) throw new Error(`Unexpected console output:\n${logged.join("\n")}`);
};
afterEach(expectNothingUnexpected);
afterAll(() => {
  if (recorded.length === 0) return;
  mkdirSync(UNIT_CONSOLE_FOLDER, { recursive: true });
  appendFileSync(join(UNIT_CONSOLE_FOLDER, `${process.pid}.jsonl`), `${recorded.join("\n")}\n`);
});
afterAll(expectNothingUnexpected);
