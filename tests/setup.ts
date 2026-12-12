import "@testing-library/jest-dom/vitest";
import { beforeAll, beforeEach, afterEach, afterAll } from "vitest";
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
