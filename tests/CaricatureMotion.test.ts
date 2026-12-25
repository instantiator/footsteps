import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  loudnessEnvelope,
  motionSettings,
  motionTicker,
  quietAt,
  QUIET_ATTRIBUTE,
} from "../src/components/core/scene/CaricatureMotion";

/** A second of a 440 Hz tone at 1000 samples a second, then `silence` seconds of nothing, then another second. */
const toneSilenceTone = (silence: number): Float32Array => {
  const rate = 1000;
  const tone = Array.from({ length: rate }, (_, index) => 0.5 * Math.sin((2 * Math.PI * 440 * index) / rate));
  return Float32Array.from([...tone, ...Array<number>(Math.round(silence * rate)).fill(0), ...tone]);
};

describe("loudnessEnvelope and quietAt", () => {
  const envelope = loudnessEnvelope(toneSilenceTone(1), 1000, 50);

  it("measures each 50 ms window's level, loud in the tone and silent between", () => {
    expect(envelope.windowSeconds).toBeCloseTo(0.05);
    expect(envelope.db).toHaveLength(60);
    expect(envelope.db[10]).toBeGreaterThan(-10);
    expect(envelope.db[30]).toBe(-Infinity);
  });

  it("is quiet only once the sound has been below the threshold for the whole quiet time", () => {
    // The silence runs from 1 s to 2 s
    expect(quietAt(envelope, 1.3, -40, 400)).toBe(false);
    expect(quietAt(envelope, 1.45, -40, 400)).toBe(true);
    expect(quietAt(envelope, 1.95, -40, 400)).toBe(true);
    // Loud again in the first window of the tone
    expect(quietAt(envelope, 2.01, -40, 400)).toBe(false);
  });

  it("is never quiet before the quiet time has passed from the start", () => {
    expect(quietAt(loudnessEnvelope(new Float32Array(1000), 1000), 0.2, -40, 400)).toBe(false);
  });
});

describe("motionSettings", () => {
  it("reads each attribute, falling back to its default when missing or not a number", () => {
    const figure = document.createElement("div");
    expect(motionSettings(figure)).toEqual({
      quietThreshold: -40,
      quietMs: 400,
      bounceFactor: 0,
      bounceEveryMs: 2000,
      leanFactor: 0,
      leanEveryMs: 1000,
      mirror: false,
    });
    figure.setAttribute("data-quiet-threshold", "-30");
    figure.setAttribute("data-bounce-factor", "0.5");
    figure.setAttribute("data-lean-every-ms", "soon");
    figure.setAttribute("data-talk-animation-mirror", "");
    expect(motionSettings(figure)).toMatchObject({
      quietThreshold: -30,
      bounceFactor: 0.5,
      leanEveryMs: 1000,
      mirror: true,
    });
  });
});

describe("motionTicker", () => {
  const animate = vi.fn<Element["animate"]>(
    () => Object.assign(new EventTarget(), { cancel: vi.fn() }) as EventTarget & Pick<Animation, "cancel"> as Animation,
  );
  const keyframesOf = (call: number) => animate.mock.calls[call][0] as Keyframe[];
  const hops = () =>
    animate.mock.calls.flatMap((call, index) => ("translate" in (call[0] as Keyframe[])[0] ? [index] : []));
  const leans = () =>
    animate.mock.calls.flatMap((call, index) => ("rotate" in (call[0] as Keyframe[])[0] ? [index] : []));

  const figure = (attributes: Record<string, string>) => {
    const made = document.createElement("div");
    Object.entries(attributes).forEach(([name, value]) => made.setAttribute(name, value));
    return made;
  };

  beforeEach(() => {
    animate.mockClear();
    Element.prototype.animate = animate;
  });

  it("neither hops nor leans with no factors", () => {
    const { tick } = motionTicker(figure({}), { random: () => 0 });
    for (let now = 0; now <= 10000; now += 100) tick({ now, speaking: true, quiet: false });
    expect(animate).not.toHaveBeenCalled();
  });

  it("at factor 1, hops as it starts and each interval, between two spots, and leans each lean interval", () => {
    const { tick } = motionTicker(figure({ "data-bounce-factor": "1", "data-lean-factor": "1" }), {
      random: () => 0.75,
    });
    for (let now = 0; now <= 4000; now += 100) tick({ now, speaking: true, quiet: false });
    // Hops at 0, 2 and 4 s: out to one side, back, and out again
    expect(hops().map((call) => [keyframesOf(call)[0].translate, keyframesOf(call)[2].translate])).toEqual([
      ["0% 0", "-8% 0"],
      ["-8% 0", "0% 0"],
      ["0% 0", "-8% 0"],
    ]);
    // Leans at 0, 1, 2, 3 and 4 s, to 0.75 of the way to 10°, the first from upright
    expect(leans()).toHaveLength(5);
    expect(keyframesOf(leans()[0])).toEqual([{ rotate: "0deg" }, { rotate: "5deg" }]);
    expect(animate.mock.calls[0][1]).toMatchObject({ composite: "add", fill: "forwards" });
  });

  it("leans at most 10° either way", () => {
    let roll = 0;
    const rolls = [0, 0, 0, 0.999, 0];
    const { tick } = motionTicker(figure({ "data-lean-factor": "1" }), { random: () => rolls[roll++ % rolls.length] });
    for (let now = 0; now <= 2000; now += 1000) tick({ now, speaking: true, quiet: false });
    const angles = leans().map((call) => parseFloat(String(keyframesOf(call)[1].rotate)));
    expect(angles.length).toBeGreaterThan(0);
    for (const angle of angles) expect(Math.abs(angle)).toBeLessThanOrEqual(10);
  });

  it("is quiet only while speaking, and starts its chances afresh when it animates again", () => {
    const caricature = figure({ "data-bounce-factor": "1" });
    const { tick } = motionTicker(caricature, { random: () => 0 });
    tick({ now: 0, speaking: true, quiet: false });
    tick({ now: 500, speaking: true, quiet: true });
    expect(caricature.hasAttribute(QUIET_ATTRIBUTE)).toBe(true);
    tick({ now: 2500, speaking: true, quiet: true });
    expect(hops()).toHaveLength(1);
    tick({ now: 2600, speaking: true, quiet: false });
    expect(caricature.hasAttribute(QUIET_ATTRIBUTE)).toBe(false);
    expect(hops()).toHaveLength(2);
    tick({ now: 2700, speaking: false, quiet: true });
    expect(caricature.hasAttribute(QUIET_ATTRIBUTE)).toBe(false);
  });

  it("stands upright again when stopped, and only if it leaned", () => {
    const leaning = motionTicker(figure({ "data-lean-factor": "1" }), { random: () => 0 });
    leaning.tick({ now: 0, speaking: true, quiet: false });
    leaning.stop();
    expect(keyframesOf(leans().at(-1)!).at(-1)).toEqual({ rotate: "0deg" });
    animate.mockClear();
    motionTicker(figure({}), { random: () => 0 }).stop();
    expect(animate).not.toHaveBeenCalled();
  });

  it("moves nothing with motion reduced, though it still falls quiet", () => {
    const caricature = figure({ "data-bounce-factor": "1", "data-lean-factor": "1" });
    const { tick } = motionTicker(caricature, { random: () => 0, reducedMotion: true });
    tick({ now: 0, speaking: true, quiet: false });
    tick({ now: 100, speaking: true, quiet: true });
    expect(animate).not.toHaveBeenCalled();
    expect(caricature.hasAttribute(QUIET_ATTRIBUTE)).toBe(true);
  });

  it("with the mirror on, hinges each head flap on a side chosen afresh", () => {
    let roll = 0;
    const caricature = figure({ "data-talk-animation-mirror": "" });
    const head = document.createElement("img");
    head.dataset.role = "head-top";
    caricature.append(head);
    motionTicker(caricature, { random: () => [0.2, 0.8][roll++ % 2] });
    const sides = Array.from({ length: 4 }, () => {
      head.dispatchEvent(new Event("animationiteration", { bubbles: true }));
      return head.style.getPropertyValue("--caricature-flap-side");
    });
    expect(sides).toEqual(["1", "-1", "1", "-1"]);
  });
});
