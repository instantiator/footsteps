import { describe, expect, it } from "vitest";
import { floorScale } from "../src/components/camera/FloorSize";
import {
  darkness,
  flashAt,
  flashStyle,
  fogClearRadius,
  flashGapMs,
  lightningAt,
  type Lightning,
  smokeMetres,
} from "../src/components/core/weather/WeatherProfiles";

describe("the weather profiles", () => {
  it("narrows the fog's clear radius along its table, and between its points", () => {
    expect([0.2, 0.4, 0.6, 0.8, 1].map(fogClearRadius)).toEqual([0.9, 0.66, 0.33, 0.1, 0]);
    expect(fogClearRadius(0.3)).toBeCloseTo(0.78);
  });

  it("flashes about once a second at full storm, less often as it drops, never under the least gap", () => {
    expect(flashGapMs(1, false, 0)).toBe(1000);
    expect(flashGapMs(1, false, 1)).toBeCloseTo(1300);
    expect(flashGapMs(0.25, false, 0.5)).toBeCloseTo(4000);
    expect(flashGapMs(5, false, 0)).toBe(flashStyle(false).minGapMs);
  });

  it("keeps flashes slow, gentle and far apart in safe mode, and lightens the dark to make up", () => {
    const [normal, safe] = [flashStyle(false), flashStyle(true)];
    expect(flashGapMs(1, true, 0)).toBe(4000);
    expect(safe.rampMs).toBeGreaterThanOrEqual(10 * normal.rampMs);
    expect(safe.peak).toBeLessThan(normal.peak);
    expect(darkness(1, false)).toBe(1);
    expect(darkness(1, true)).toBeCloseTo(0.6);
  });

  it("flashes within a couple of seconds of a storm easing in, however faintly it began", () => {
    const lightning: Lightning = { began: -Infinity, jitter: 0.5 };
    const flashes: number[] = [];
    // The storm eases from 0 to 0.8 over 2 s, then holds; one frame every 16 ms for 10 s
    for (let now = 0; now < 10000; now += 16) {
      const level = Math.min(0.8, (0.8 * now) / 2000);
      lightningAt(lightning, { level, safe: false }, now, () => 0.5);
      if (lightning.began === now) flashes.push(now);
    }
    const seen = flashes.filter((at) => at > 500);
    expect(seen[0]).toBeLessThan(3000);
    expect(seen.length).toBeGreaterThanOrEqual(6);
  });

  it("ramps a flash up, then fades it out", () => {
    const style = flashStyle(false);
    expect(flashAt(-1, style)).toBe(0);
    expect(flashAt(style.rampMs / 2, style)).toBeCloseTo(0.5);
    expect(flashAt(style.rampMs, style)).toBeCloseTo(1);
    expect(flashAt(style.rampMs + style.fadeMs + 1, style)).toBe(0);
  });

  it("raises smoke to the ankle at 0.5 and the shin at 1, the same height in metres on any floor", () => {
    expect(smokeMetres(0.5)).toBeCloseTo(0.1);
    expect(smokeMetres(1)).toBeCloseTo(0.35);
    const [small, large] = [floorScale({ width: 4, depth: 3 }), floorScale({ width: 8, depth: 6 })];
    expect(smokeMetres(1) * small.metre).toBeCloseTo(8.75);
    expect(smokeMetres(1) * large.metre).toBeCloseTo(4.375);
  });
});
