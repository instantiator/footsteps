import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SCENE_FRAME_CLASS } from "../src/components/core/effects/EffectTargets";
import {
  ItemEffects,
  coverScale,
  drawnBy,
  fallDistance,
  highlightKeyframes,
  moveOffsets,
  type EffectRun,
} from "../src/components/core/effects/ItemEffects";
import { isSliding, keepSlides, slidValues } from "../src/components/core/effects/ItemSlide";
import { quakeRamp, quakeSteps } from "../src/components/core/effects/QuakeSteps";

const SCENE = { left: 0, top: 0, right: 1000, bottom: 500, width: 1000, height: 500 };

describe("quakeSteps", () => {
  const shape = { dx: 2, dy: 4, cycles: 3, strength: () => 1 };

  it("goes from rest to rest, in order, once there and back per cycle", () => {
    const steps = quakeSteps(shape);
    expect(steps).toHaveLength(1 + 3 * 3);
    expect(steps[0]).toEqual({ offset: 0, x: 0, y: 0 });
    expect(steps.at(-1)).toEqual({ offset: 1, x: 0, y: 0 });
    const offsets = steps.map(({ offset }) => offset);
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
  });

  it("stays within dx and dy, going each way", () => {
    const steps = quakeSteps(shape);
    for (const { x, y } of steps) {
      expect(Math.abs(x)).toBeLessThanOrEqual(2);
      expect(Math.abs(y)).toBeLessThanOrEqual(4);
    }
    expect(steps[1].x).toBeCloseTo(-steps[2].x);
    expect(steps[1].y).toBeCloseTo(-steps[2].y);
  });

  it("reaches the full size when the shake is at its largest", () => {
    const steps = quakeSteps({ ...shape, random: () => 0.999 });
    expect(Math.abs(steps[1].x)).toBeCloseTo(2, 1);
  });

  it("follows the strength through the quake", () => {
    const steps = quakeSteps({ ...shape, strength: (progress) => 1 - progress, random: () => 0.999 });
    const sizes = steps.filter(({ x }) => x !== 0).map(({ x }) => Math.abs(x));
    expect(sizes).toEqual([...sizes].sort((a, b) => b - a));
  });

  it("has no movement at no strength", () => {
    expect(quakeSteps({ ...shape, strength: () => 0 }).every(({ x, y }) => Math.abs(x) + Math.abs(y) === 0)).toBe(true);
  });

  it("moves only the way asked", () => {
    expect(quakeSteps({ ...shape, dy: 0 }).every(({ y }) => y === 0)).toBe(true);
  });
});

describe("drawnBy", () => {
  it("leaves a point where it is with no transform", () => {
    expect(drawnBy("none", { x: 3, y: 4 })).toEqual({ x: 3, y: 4 });
  });

  it("moves and scales a point by a 2D matrix", () => {
    expect(drawnBy("matrix(2, 0, 0, 2, 10, -5)", { x: 3, y: 4 })).toEqual({ x: 16, y: 3 });
  });

  it("projects a point through a matrix3d's perspective", () => {
    const transform = "matrix3d(1, 0, 0, 0.01, 0, 1, 0, 0, 0, 0, 1, 0, 20, 0, 0, 1)";
    expect(drawnBy(transform, { x: 100, y: 50 })).toEqual({ x: 60, y: 25 });
  });
});

describe("coverScale", () => {
  it("leaves an item alone unless it reaches every edge of the scene", () => {
    expect(coverScale({ ...SCENE, right: 900, width: 900 }, SCENE, 1, 1)).toBe(1);
  });

  it("enlarges a full-size item just enough to cover the shake, at its largest need", () => {
    expect(coverScale(SCENE, SCENE, 1, 0)).toBeCloseTo(1.02);
    expect(coverScale(SCENE, SCENE, 0, 5)).toBeCloseTo(1.1);
    expect(coverScale(SCENE, SCENE, 1, 5)).toBeCloseTo(1.1);
  });
});

describe("fallDistance", () => {
  it("takes the item's top past the scene's bottom", () => {
    expect(fallDistance(100, SCENE)).toBe(80);
    expect(fallDistance(0, SCENE)).toBe(100);
  });
});

describe("moveOffsets", () => {
  const measures = {
    visual: { x: 200, y: 100 },
    layout: { x: 100, y: 100 },
    scene: SCENE,
    centreOf: (selector: string) => (selector === "#platform" ? { x: 500, y: 250 } : undefined),
  };

  it("takes a place in the scene as where its centre goes", () => {
    const [, end] = moveOffsets(undefined, { left: 50, top: 20 }, measures);
    expect(end).toEqual({ x: 40, y: 0 }); // 500, 100 on screen is 400 across and 0 down from the layout position
  });

  it("begins where the element appears, part way through an earlier move", () => {
    const [start] = moveOffsets(undefined, { left: 50, top: 20 }, measures);
    expect(start).toEqual({ x: 10, y: 0 });
  });

  it("takes a start", () => {
    const [start] = moveOffsets({ left: 10, top: 40 }, { left: 50, top: 20 }, measures);
    expect(start).toEqual({ x: 0, y: 20 });
  });

  it("takes an amount from where the element appears", () => {
    const [, end] = moveOffsets(undefined, { by: { left: 10, top: -10 } }, measures);
    expect(end).toEqual({ x: 20, y: -10 });
  });

  it("takes an amount from the centre of another element", () => {
    const [, end] = moveOffsets(undefined, { from: "#platform", left: 0, top: -10 }, measures);
    expect(end).toEqual({ x: 40, y: 20 });
  });

  it("uses where the element appears if the other element has gone", () => {
    const [, end] = moveOffsets(undefined, { from: "#gone", left: 0, top: 0 }, measures);
    expect(end).toEqual({ x: 10, y: 0 });
  });
});

describe("highlightKeyframes", () => {
  const own = { filter: "none", boxShadow: "none" };

  it("spaces the steps by their durations, ending at 1", () => {
    const keyframes = highlightKeyframes(
      [
        { filter: "brightness(2)", durationMs: 100 },
        { filter: "brightness(3)", durationMs: 300 },
      ],
      own,
    );
    expect(keyframes.map(({ offset }) => offset)).toEqual([0, 0.25, 1]);
  });

  it("applies a step without an easing at full strength throughout", () => {
    const [first, second] = highlightKeyframes([{ filter: "brightness(2)" }], own);
    expect(first).toMatchObject({ filter: "brightness(2)", easing: "step-end", offset: 0 });
    expect(second).toMatchObject({ filter: "brightness(2)", offset: 1 });
  });

  it("builds a step with an easing from the element's own styles, then from the step before", () => {
    const keyframes = highlightKeyframes(
      [
        { filter: "brightness(2)", easing: "ease-in", durationMs: 500 },
        { filter: "brightness(1)", easing: "ease-out", durationMs: 500 },
      ],
      own,
    );
    expect(keyframes).toEqual([
      { filter: "none", boxShadow: "none", offset: 0, easing: "ease-in" },
      { filter: "brightness(2)", boxShadow: "none", offset: 0.5, easing: "ease-out" },
      { filter: "brightness(1)", boxShadow: "none", offset: 1 },
    ]);
  });

  it("gives a step's other styles the element's own values", () => {
    const keyframes = highlightKeyframes([{ filter: "brightness(2)" }, { shadow: "0 0 1cqw gold" }], own);
    expect(keyframes[1]).toMatchObject({ filter: "none", boxShadow: "0 0 1cqw gold" });
  });
});

describe("ItemEffects", () => {
  /** An animation, as effects use it. */
  const animation = () => ({
    onfinish: null as Animation["onfinish"],
    cancel: vi.fn(),
    persist: vi.fn(),
    finish: vi.fn(),
  });
  const animations: ReturnType<typeof animation>[] = [];
  const animate = vi.fn<Element["animate"]>(() => {
    const made = Object.assign(new EventTarget(), animation());
    animations.push(made);
    return made as EventTarget & Pick<Animation, "cancel" | "persist" | "onfinish" | "finish"> as Animation;
  });
  const run = (extra: Partial<EffectRun> = {}): EffectRun => ({
    onEnd: vi.fn(),
    reducedMotion: false,
    safeMotion: false,
    find: () => undefined,
    ...extra,
  });
  const element = (className = "") => {
    const made = document.createElement("div");
    made.className = className;
    document.body.append(made);
    return made;
  };
  const translatesOf = (call: number) => (animate.mock.calls[call][0] as Keyframe[]).map((k) => k.translate);
  const optionsOf = (call: number) => animate.mock.calls[call][1] as KeyframeAnimationOptions;

  beforeEach(() => {
    animate.mockClear();
    animations.length = 0;
    Element.prototype.animate = animate;
  });
  afterEach(() => {
    document.body.innerHTML = "";
  });

  it("tells the rule an effect was cut short when stopped or started again, and not that it finished", () => {
    const target = element();
    const effects = new ItemEffects();
    const first = run({ onCancel: vi.fn() });
    effects.fall({ effect: "item-fall" }, [target], first);
    const again = run({ onCancel: vi.fn() });
    effects.fall({ effect: "item-fall" }, [target], again);
    expect(first.onCancel).toHaveBeenCalledExactlyOnceWith(target);
    effects.stop([target], "item-fall");
    expect(again.onCancel).toHaveBeenCalledExactlyOnceWith(target);
    expect([first.onEnd, again.onEnd].map((onEnd) => vi.mocked(onEnd).mock.calls.length)).toEqual([0, 0]);
  });

  it("spins an item off the scene, turning and fading by filter, and adds to its placement", () => {
    const target = element();
    const ended = run();
    new ItemEffects().spinAway(
      { effect: "item-spin-away", angle: { min: 90, max: 90 }, rotations: 1, opacity: 0, durationMs: 600 },
      [target],
      ended,
    );
    const [start, end] = animate.mock.calls[0][0] as Keyframe[];
    expect(start).toMatchObject({ translate: "0px 0px", rotate: "0deg", filter: "opacity(1)" });
    expect(end).toMatchObject({ filter: "opacity(0)" });
    expect(String(end.rotate)).toMatch(/^-?360deg$/);
    expect(String(end.translate)).toMatch(/^[\d.]+px -?0px$/); // straight right, to the edge
    expect(optionsOf(0)).toMatchObject({ composite: "add", duration: 600, fill: "forwards" });
  });

  it("turns about the element's centre with pivot centre, fading through every keyframe", () => {
    const target = element();
    Object.defineProperty(target, "offsetHeight", { value: 200 });
    Object.defineProperty(target, "offsetWidth", { value: 100 });
    target.style.transformOrigin = "50px 200px"; // its feet, as floor placement anchors it
    new ItemEffects().spinAway(
      { effect: "item-spin-away", angle: { min: 0, max: 0 }, rotations: 1, opacity: 0, pivot: "centre" },
      [target],
      run(),
    );
    const frames = animate.mock.calls[0][0] as Keyframe[];
    expect(frames.length).toBeGreaterThan(30);
    const half = frames[(frames.length - 1) / 2];
    expect(Math.abs(parseFloat(String(half.rotate)))).toBe(180);
    // Turned half way about its feet, its centre would be 200px lower: it is moved back up by that, on its way up
    const rise = (frame: Keyframe) => String(frame.translate).split(" ").map(parseFloat);
    const [, end] = rise(frames[frames.length - 1]);
    expect(rise(half)[0]).toBeCloseTo(0);
    expect(rise(half)[1]).toBeCloseTo(end / 2 - 200);
    expect(half.filter).toBe("opacity(0.5)");
  });

  it("adds to what the element has, so its template's positioning still applies", () => {
    new ItemEffects().fall({ effect: "item-fall" }, [element()], run());
    expect(optionsOf(0).composite).toBe("add");
  });

  it("keeps a fall at its end, against the browser dropping it for a later effect", () => {
    new ItemEffects().fall({ effect: "item-fall", durationMs: 500, easing: "ease-in" }, [element()], run());
    expect(optionsOf(0)).toMatchObject({ duration: 500, easing: "ease-in", fill: "forwards" });
    expect(animations[0].persist).toHaveBeenCalled();
  });

  it("repeats an indefinite fall from its start, with no end to stay at", () => {
    new ItemEffects().fall({ effect: "item-fall", durationMs: "indefinite", cycleMs: 700 }, [element()], run());
    expect(optionsOf(0)).toMatchObject({ duration: 700, iterations: Infinity });
    expect(optionsOf(0).fill).toBeUndefined();
    expect(animations[0].persist).not.toHaveBeenCalled();
  });

  it("falls further by a shake that is under way, so it isn't left short of the edge when that ends", () => {
    const fallsBy = (shake: boolean) => {
      animate.mockClear();
      const effects = new ItemEffects();
      const target = element();
      if (shake) effects.quake({ effect: "quake", dy: 5 }, [target], run());
      effects.fall({ effect: "item-fall" }, [target], run());
      return translatesOf(animate.mock.calls.length - 1).at(-1);
    };
    expect(fallsBy(false)).toBe("0cqw 100cqh");
    expect(fallsBy(true)).toBe("0cqw 105cqh");
  });

  it("restarts an effect fired again, without that counting as an end", () => {
    const effects = new ItemEffects();
    const target = element();
    const onEnd = vi.fn();
    effects.fall({ effect: "item-fall" }, [target], run({ onEnd }));
    const [first] = animations;
    effects.fall({ effect: "item-fall" }, [target], run({ onEnd }));
    expect(first.cancel).toHaveBeenCalled();
    expect(first.onfinish).toBeNull();
    expect(animations).toHaveLength(2);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("runs different effects together", () => {
    const effects = new ItemEffects();
    const target = element();
    effects.fall({ effect: "item-fall" }, [target], run());
    effects.quake({ effect: "quake", dx: 1 }, [target], run());
    expect(animations[0].cancel).not.toHaveBeenCalled();
    expect(animations).toHaveLength(2);
  });

  it("reports an effect ending, for each element", () => {
    const onEnd = vi.fn();
    const [a, b] = [element(), element()];
    new ItemEffects().fall({ effect: "item-fall" }, [a, b], run({ onEnd }));
    const finished = animations[1].onfinish as ((event: AnimationPlaybackEvent) => void) | null;
    finished?.(new Event("finish") as AnimationPlaybackEvent);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(b);
  });

  describe("highlight", () => {
    const sequence = [
      { filter: "brightness(2)", durationMs: 100 },
      { filter: "brightness(1)", durationMs: 300 },
    ];

    it("plays once by default, returning to the element's own styles", () => {
      new ItemEffects().highlight({ effect: "highlight", sequence }, [element()], run());
      expect(optionsOf(0)).toMatchObject({ duration: 400, iterations: 1, composite: "replace" });
      expect(optionsOf(0).fill).toBeUndefined();
    });

    it("repeats for a number's length, or until stopped", () => {
      new ItemEffects().highlight({ effect: "highlight", sequence, durationMs: 1000 }, [element()], run());
      expect(optionsOf(0).iterations).toBe(2.5);
      new ItemEffects().highlight({ effect: "highlight", sequence, durationMs: "indefinite" }, [element()], run());
      expect(optionsOf(1).iterations).toBe(Infinity);
    });

    it("does nothing with a sequence of no length", () => {
      new ItemEffects().highlight({ effect: "highlight", sequence: [{ durationMs: 0 }] }, [element()], run());
      expect(animate).not.toHaveBeenCalled();
    });
  });

  describe("stop", () => {
    const fallAndQuake = (effects: ItemEffects, target: Element) => {
      effects.fall({ effect: "item-fall" }, [target], run());
      effects.quake({ effect: "quake", dx: 1 }, [target], run());
    };

    it("ends only the effect it names, without that counting as an end", () => {
      const effects = new ItemEffects();
      const target = element();
      fallAndQuake(effects, target);
      effects.stop([target], "quake");
      expect(animations[0].cancel).not.toHaveBeenCalled();
      expect(animations[1].cancel).toHaveBeenCalled();
      expect(animations[1].onfinish).toBeNull();
    });

    it("ends everything on the element without a name", () => {
      const effects = new ItemEffects();
      const target = element();
      fallAndQuake(effects, target);
      effects.stop([target], undefined);
      expect(animations[0].cancel).toHaveBeenCalled();
      expect(animations[1].cancel).toHaveBeenCalled();
    });

    it("does nothing to an element not running it", () => {
      expect(() => new ItemEffects().stop([element()], "quake")).not.toThrow();
    });
  });

  describe("for players who prefer reduced motion", () => {
    const reduced = (onEnd = vi.fn()) => run({ reducedMotion: true, onEnd });

    it("doesn't play a quake, and still counts it as ending", () => {
      const onEnd = vi.fn();
      new ItemEffects().quake({ effect: "quake", dx: 1 }, [element()], reduced(onEnd));
      expect(animate).not.toHaveBeenCalled();
      expect(onEnd).toHaveBeenCalledTimes(1);
    });

    it("jumps a fall to its end, even an indefinite one", () => {
      new ItemEffects().fall({ effect: "item-fall", durationMs: "indefinite" }, [element()], reduced());
      expect(optionsOf(0)).toMatchObject({ duration: 0, fill: "forwards" });
      expect(optionsOf(0).iterations).toBeUndefined();
    });

    it("jumps a move to its end", () => {
      new ItemEffects().move({ effect: "item-move", end: { left: 0, top: 0 } }, [element()], reduced());
      expect(optionsOf(0)).toMatchObject({ duration: 0, fill: "forwards" });
    });
  });

  describe("quake", () => {
    const quakeOf = (consistentMotion: boolean, elements: Element[]) =>
      new ItemEffects().quake({ effect: "quake", dx: 5, dy: 5, durationMs: 300, consistentMotion }, elements, run());

    it("gives each element the same motion by default", () => {
      quakeOf(true, [element(), element()]);
      expect(translatesOf(0)).toEqual(translatesOf(1));
    });

    it("gives each element its own motion when asked", () => {
      quakeOf(false, [element(), element()]);
      expect(translatesOf(0)).not.toEqual(translatesOf(1));
    });

    it("keeps a dialog's frames together regardless", () => {
      quakeOf(false, [element(SCENE_FRAME_CLASS), element(SCENE_FRAME_CLASS)]);
      expect(translatesOf(0)).toEqual(translatesOf(1));
    });

    it("loops one cycle when indefinite", () => {
      new ItemEffects().quake({ effect: "quake", dx: 5, durationMs: "indefinite", cycleMs: 80 }, [element()], run());
      expect(optionsOf(0)).toMatchObject({ duration: 80, iterations: Infinity });
      expect(translatesOf(0)).toHaveLength(4);
    });

    it("has no end to stay at", () => {
      new ItemEffects().quake({ effect: "quake", dx: 5 }, [element()], run());
      expect(optionsOf(0).fill).toBeUndefined();
    });
  });

  describe("slide", () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance"] });
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    /** A copy holding a shape and its shadow, both on the floor at depth -100. */
    const copy = () => {
      const made = element();
      made.innerHTML = '<i class="shape" data-floor-y="-100"></i><i class="shadow" data-floor-y="-100"></i>';
      return made;
    };
    const depths = (holder: Element) =>
      Array.from(holder.querySelectorAll("[data-floor-y]"), (item) => Number(item.getAttribute("data-floor-y")));

    it("moves every floor item an element holds steadily to the depth, together, then ends", () => {
      const holder = copy();
      const ended = run();
      new ItemEffects().slide({ effect: "item-slide", to: { y: 100 }, durationMs: 1000 }, [holder], ended);
      vi.advanceTimersByTime(500);
      const [shape, shadow] = depths(holder);
      expect(shape).toBeCloseTo(0, -1);
      expect(shadow).toBe(shape);
      expect(ended.onEnd).not.toHaveBeenCalled();
      vi.advanceTimersByTime(600);
      expect(depths(holder)).toEqual([100, 100]);
      expect(ended.onEnd).toHaveBeenCalledExactlyOnceWith(holder);
    });

    it("runs for players who prefer reduced motion, as it is how the item moves", () => {
      const holder = copy();
      new ItemEffects().slide(
        { effect: "item-slide", to: { y: 100 }, durationMs: 1000 },
        [holder],
        run({ reducedMotion: true }),
      );
      vi.advanceTimersByTime(500);
      expect(depths(holder)[0]).toBeGreaterThan(-100);
      expect(depths(holder)[0]).toBeLessThan(100);
    });

    it("marks its element sliding until a frame after it stops", () => {
      const holder = copy();
      new ItemEffects().slide({ effect: "item-slide", to: { y: 100 }, durationMs: 100 }, [holder], run());
      expect(isSliding(holder)).toBe(true);
      vi.advanceTimersByTime(110);
      expect(isSliding(holder)).toBe(true);
      vi.advanceTimersByTime(20);
      expect(isSliding(holder)).toBe(false);
    });

    it("stays where it slid through a re-render that writes the same template, not one that moves it", () => {
      const holder = copy();
      new ItemEffects().slide({ effect: "item-slide", to: { y: 100 }, durationMs: 100 }, [holder], run());
      vi.advanceTimersByTime(130);
      const morph = (templateY: string) => {
        const callbacks = keepSlides();
        const items = [...holder.querySelectorAll("[data-floor-y]")];
        items.forEach((item) => callbacks.beforeNodeMorphed(item));
        items.forEach((item) => item.setAttribute("data-floor-y", templateY));
        items.forEach((item) => callbacks.afterNodeMorphed(item));
      };
      morph("-100");
      expect(depths(holder)).toEqual([100, 100]);
      morph("40");
      expect(depths(holder)).toEqual([40, 40]);
      morph("40");
      expect(depths(holder)).toEqual([40, 40]);
    });

    it("stops where it is, without ending, when stopped or its element leaves the page", () => {
      const [stopped, removed] = [copy(), copy()];
      const effects = new ItemEffects();
      const ended = run({ onCancel: vi.fn() });
      effects.slide({ effect: "item-slide", to: { y: 100 }, durationMs: 1000 }, [stopped, removed], ended);
      vi.advanceTimersByTime(300);
      effects.stop([stopped], "item-slide");
      removed.remove();
      const [atStop, atRemoval] = [depths(stopped), depths(removed)];
      vi.advanceTimersByTime(1000);
      expect([depths(stopped), depths(removed)]).toEqual([atStop, atRemoval]);
      expect(ended.onCancel).toHaveBeenCalledExactlyOnceWith(stopped);
      expect(ended.onEnd).not.toHaveBeenCalled();
    });

    it("slides across and up too, to places in the scene, leaving items with no value on an axis where they are", () => {
      const holder = element();
      holder.innerHTML =
        '<i class="shape" data-floor-x="10" data-floor-y="0" data-floor-height="40"></i><i class="shadow" data-floor-x="10" data-floor-y="0"></i>';
      new ItemEffects().slide(
        { effect: "item-slide", to: { x: "right", y: { by: 20 }, z: 10 }, durationMs: 1000 },
        [holder],
        run(),
      );
      vi.advanceTimersByTime(1100);
      const [shape, shadow] = holder.querySelectorAll("i");
      expect([shape, shadow].map((item) => item.getAttribute("data-floor-x"))).toEqual(["100", "100"]);
      expect([shape, shadow].map((item) => item.getAttribute("data-floor-y"))).toEqual(["20", "20"]);
      expect([shape.getAttribute("data-floor-height"), shadow.hasAttribute("data-floor-height")]).toEqual([
        "10",
        false,
      ]);
    });

    it("ends within its limits, sliding an axis named only in them back inside, and ignores an edge never drawn", () => {
      const holder = element();
      holder.innerHTML = '<i data-floor-x="-20" data-floor-y="0" data-floor-height="160"></i>';
      new ItemEffects().slide(
        {
          effect: "item-slide",
          to: { z: 18 },
          atLeast: { x: "left", z: 30 },
          atMost: { z: "at-top-edge" },
          durationMs: 1000,
        },
        [holder],
        run(),
      );
      vi.advanceTimersByTime(1100);
      const item = holder.querySelector("i");
      expect([item?.getAttribute("data-floor-x"), item?.getAttribute("data-floor-height")]).toEqual(["0", "30"]);
    });

    it("follows its easing through the slide", () => {
      const easing = vi.fn((progress: number) => progress * progress);
      vi.stubGlobal(
        "KeyframeEffect",
        class {
          time = 0;
          getComputedTiming = () => ({ progress: easing(this.time / 1000) });
        },
      );
      vi.stubGlobal(
        "Animation",
        class {
          effect: { time: number };
          constructor(effect: { time: number }) {
            this.effect = effect;
          }
          set currentTime(ms: number) {
            this.effect.time = ms;
          }
        },
      );
      const holder = copy();
      new ItemEffects().slide(
        { effect: "item-slide", to: { y: 100 }, easing: "ease-in", durationMs: 1000 },
        [holder],
        run(),
      );
      vi.advanceTimersByTime(500);
      vi.unstubAllGlobals();
      expect(depths(holder)[0]).toBeCloseTo(-50, -1);
    });

    it("ends at once, with a warning, on an element with no floor depth", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
      const ended = run();
      const bare = element();
      new ItemEffects().slide({ effect: "item-slide", to: { y: 100 }, durationMs: 1000 }, [bare], ended);
      expect(ended.onEnd).toHaveBeenCalledExactlyOnceWith(bare);
      expect(warn).toHaveBeenCalledOnce();
    });
  });
});

describe("slidValues", () => {
  it("moves each item by the same amount, so they keep their distance", () => {
    expect(slidValues([-100, -90], 200, 0.5)).toEqual([0, 10]);
    expect(slidValues([-100, -90], 200, 1)).toEqual([100, 110]);
    expect(slidValues([10], 20, 0)).toEqual([10]);
  });
});

describe("quakeRamp", () => {
  it("rises from still over rampInMs, and falls to still over rampOutMs", () => {
    const ramp = quakeRamp(1000, 500, 4000);
    expect([0, 0.125, 0.25, 0.5, 0.9375, 1].map(ramp)).toEqual([0, 0.5, 1, 1, 0.5, 0]);
  });

  it("is full strength throughout with no ramps", () => {
    expect([0, 0.5, 1].map(quakeRamp(undefined, undefined, 1000))).toEqual([1, 1, 1]);
  });
});

describe("item static", () => {
  const run = (onEnd = vi.fn()): EffectRun => ({
    onEnd,
    reducedMotion: false,
    safeMotion: false,
    find: () => undefined,
  });
  const element = () => {
    const made = document.createElement("div");
    vi.spyOn(made, "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ width: 100, height: 200 }));
    document.body.append(made);
    return made;
  };
  const mask = (of: HTMLElement) => of.style.getPropertyValue("mask-image");

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it("masks the element while it runs, and unmasks it once, at its end", () => {
    const target = element();
    const onEnd = vi.fn();
    new ItemEffects().static(
      { effect: "item-static", proportion: 1, easeMs: 0, durationMs: 1000 },
      [target],
      run(onEnd),
    );
    expect(mask(target)).toMatch(/^url\("?data:image\/png/);
    vi.advanceTimersByTime(500);
    expect(mask(target)).not.toBe("");
    vi.advanceTimersByTime(600);
    expect(mask(target)).toBe("");
    expect(onEnd).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(1000);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("holds until stopped, which unmasks it without ending it", () => {
    const target = element();
    const effects = new ItemEffects();
    const onEnd = vi.fn();
    effects.static({ effect: "item-static", proportion: 1, durationMs: "indefinite" }, [target], run(onEnd));
    vi.advanceTimersByTime(5000);
    expect(mask(target)).not.toBe("");
    effects.stop([target], "item-static");
    expect(mask(target)).toBe("");
    expect(effects.isRunning(target)).toBe(false);
    expect(onEnd).not.toHaveBeenCalled();
  });

  it("keeps only the latest on an element when started again", () => {
    const target = element();
    const effects = new ItemEffects();
    const first = vi.fn();
    effects.static({ effect: "item-static", durationMs: "indefinite" }, [target], run(first));
    effects.static({ effect: "item-static", durationMs: 1000 }, [target], run());
    expect(mask(target)).not.toBe("");
    vi.advanceTimersByTime(1100);
    expect(mask(target)).toBe("");
    expect(first).not.toHaveBeenCalled();
  });
});
