import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decorateGameState,
  matchTarget,
  parseLines,
  summariseTemplateSource,
  TEMPLATE_HELPERS,
  TEMPLATE_RENDERED_EVENT,
  renderedMark,
  whenTemplatesRendered,
} from "../src/components/core/logic/TemplateUtils";
import type { GameState } from "../src/entities/state/GameState";
import { simpleGameState } from "./data/SampleGameState";

describe("summariseTemplateSource", () => {
  it("falls back to the id when a typed template has no location", () => {
    expect(summariseTemplateSource({ sourceType: "url" }, "r3")).toBe("url:uid:r3");
  });

  it("names a sourced template by its type and location", () => {
    expect(summariseTemplateSource({ sourceType: "relative", templateSource: "t.html" }, "r1")).toBe("relative:t.html");
  });

  it("uses the given fallback id, so it is stable across renders, for a template with no location", () => {
    expect(summariseTemplateSource({ sourceType: "embedded", content: "<p/>" }, "r1")).toBe("embedded:uid:r1");
    expect(summariseTemplateSource(undefined, "r2")).toBe("undefined:uid:r2");
  });
});

describe("decorateGameState", () => {
  const state: GameState = {
    ...simpleGameState,
    stages: simpleGameState.stages.map((s, i) => ({
      ...s,
      completion: i === 0 ? "completed" : "ready",
      availability: i === 2 ? "locked" : "unlocked",
    })),
  };
  const decorated = decorateGameState(state);
  const stages = decorated.stages;

  it("flags a completed stage as showCompleted only", () => {
    const { showCompleted, showUnlocked, showLocked } = stages[0];
    expect([showCompleted, showUnlocked, showLocked]).toEqual([true, false, false]);
  });

  it("flags an unlocked, incomplete stage as showUnlocked only", () => {
    const { showCompleted, showUnlocked, showLocked } = stages[1];
    expect([showCompleted, showUnlocked, showLocked]).toEqual([false, true, false]);
  });

  it("flags a locked stage as showLocked only", () => {
    const { showCompleted, showUnlocked, showLocked } = stages[2];
    expect([showCompleted, showUnlocked, showLocked]).toEqual([false, false, true]);
  });

  it("numbers stages from zero and from one, and counts them", () => {
    expect(stages.map((s) => s.index)).toEqual([0, 1, 2]);
    expect(stages.map((s) => s.oneIndex)).toEqual([1, 2, 3]);
    expect(decorated.totalStages).toBe(3);
  });

  it("keeps the rest of the state", () => {
    expect(decorated.gameData).toBe(state.gameData);
    expect(stages[1].stage).toBe(state.stages[1].stage);
  });
});

describe("parseLines", () => {
  it("is empty for undefined or empty text", () => {
    expect(parseLines(undefined)).toEqual([]);
    expect(parseLines("")).toEqual([]);
  });

  it("drops blank lines and trims the rest", () => {
    expect(parseLines("  one \n\n   \n\ttwo\t\nthree")).toEqual(["one", "two", "three"]);
  });
});

describe("matchTarget", () => {
  const dom = () => {
    const root = document.createElement("div");
    root.className = "lava";
    root.innerHTML = '<div id="door" class="door"><span id="knob"></span></div><p id="other"></p>';
    document.body.append(root);
    return {
      root,
      door: root.querySelector("#door")!,
      knob: root.querySelector("#knob")!,
      other: root.querySelector("#other")!,
    };
  };

  it("matches the target, or its nearest matching ancestor", () => {
    const { root, door, knob } = dom();
    expect(matchTarget({ target: door, root }, ".door")).toBe(door);
    expect(matchTarget({ target: knob, root }, ".door")).toBe(door);
    expect(matchTarget({ target: knob, root }, "#knob")).toBe(knob);
  });

  it("matches nothing when no element in the container matches", () => {
    const { root, other } = dom();
    expect(matchTarget({ target: other, root }, ".door")).toBeUndefined();
  });

  it("never matches the container itself, or anything outside it", () => {
    const { root, knob } = dom();
    expect(matchTarget({ target: knob, root }, ".lava")).toBeUndefined();
    expect(matchTarget({ target: knob, root }, "body")).toBeUndefined();
  });
});

describe("whenTemplatesRendered", () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  /** A scene's template container, rendered for the given run or not yet. */
  const container = (scope: string, renderedRun?: number) => {
    const root = document.createElement("div");
    root.dataset.sceneScope = scope;
    if (renderedRun !== undefined) root.dataset.rendered = renderedMark(scope, renderedRun);
    document.body.append(root);
    return root;
  };
  const render = (root: HTMLElement, run: number) => {
    root.dataset.rendered = renderedMark(root.dataset.sceneScope ?? "", run);
    root.dispatchEvent(new Event(TEMPLATE_RENDERED_EVENT, { bubbles: true }));
  };

  it("runs at once for a scene whose templates have rendered", () => {
    vi.useFakeTimers();
    container("a", 1);
    const then = vi.fn();
    whenTemplatesRendered("a", 1, then);
    vi.advanceTimersByTime(0);
    expect(then).toHaveBeenCalledOnce();
  });

  it("waits for a scene whose templates haven't mounted yet, as when its resources are still loading", () => {
    vi.useFakeTimers();
    const then = vi.fn();
    whenTemplatesRendered("a", 1, then);
    vi.advanceTimersByTime(10_000);
    expect(then).not.toHaveBeenCalled();
    render(container("a"), 1);
    expect(then).toHaveBeenCalledOnce();
  });

  it("waits for the last template of this run, however long it takes, and runs once", () => {
    vi.useFakeTimers();
    const [background, foreground] = [container("a", 1), container("a")];
    const then = vi.fn();
    whenTemplatesRendered("a", 2, then);
    vi.advanceTimersByTime(10_000);
    render(background, 2);
    expect(then).not.toHaveBeenCalled();
    render(foreground, 2);
    render(foreground, 2);
    expect(then).toHaveBeenCalledTimes(1);
  });

  it("runs once when its templates render before its first check", () => {
    vi.useFakeTimers();
    const root = container("a");
    const then = vi.fn();
    whenTemplatesRendered("a", 1, then);
    render(root, 1);
    vi.advanceTimersByTime(0);
    expect(then).toHaveBeenCalledOnce();
  });

  it("doesn't run once stopped", () => {
    vi.useFakeTimers();
    const root = container("a");
    const then = vi.fn();
    whenTemplatesRendered("a", 0, then)();
    render(root, 0);
    vi.advanceTimersByTime(0);
    expect(then).not.toHaveBeenCalled();
  });
});

describe("the chars template helper", () => {
  const { chars } = TEMPLATE_HELPERS;

  it("splits text into its letters", () => {
    expect(chars("abc")).toEqual(["a", "b", "c"]);
  });

  it("keeps a character made of two code units whole", () => {
    expect(chars("a🦄b")).toEqual(["a", "🦄", "b"]);
  });

  it("turns spaces into no-break spaces, so each keeps its width", () => {
    expect(chars("a b")).toEqual(["a", "\u00a0", "b"]);
  });

  it("gives nothing for a value that isn't text", () => {
    expect(chars(undefined)).toEqual([]);
    expect(chars(42)).toEqual([]);
  });
});
