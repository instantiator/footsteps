import { describe, expect, it } from "vitest";
import {
  countOf,
  newSimulation,
  step,
  type ParticleLevels,
  type WeatherField,
  type WeatherSimulation,
} from "../src/components/core/weather/WeatherParticles";
import { PARTICLE_CAPS, rainRate, snowWind } from "../src/components/core/weather/WeatherProfiles";

/** A repeatable source of numbers in [0, 1) (mulberry32). */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** A flat field: anywhere on a 100 × 100 floor, with the top of the screen 50 units up everywhere. */
const flat: WeatherField = { landing: (random) => ({ x: random() * 100, y: random() * 100 }), topAt: () => 50 };
const fields = { rain: flat, snow: flat, sparks: flat, smoke: flat };

/** Levels with only the given weather on. */
const only = (levels: Partial<ParticleLevels>): ParticleLevels => ({
  rain: 0,
  snow: 0,
  sparks: 0,
  smoke: 0,
  ...levels,
});

/** Runs a simulation for `ms` in 50 ms steps. */
const run = (sim: WeatherSimulation, ms: number, levels: ParticleLevels, safe = false) => {
  const random = seeded(1);
  for (let t = 0; t < ms; t += 50) step(sim, 50, levels, { fields, random, safe });
  return sim;
};

describe("weather particles", () => {
  it("spawns nothing at intensity 0", () => {
    expect(run(newSimulation(), 2000, only({})).particles).toHaveLength(0);
  });

  it("spawns more rain the heavier it is", () => {
    const light = run(newSimulation(), 1000, only({ rain: 0.1 })).particles.length;
    const heavy = run(newSimulation(), 1000, only({ rain: 1 })).particles.length;
    expect(light).toBeGreaterThanOrEqual(1);
    expect(light).toBeLessThanOrEqual(3);
    expect(heavy).toBeGreaterThan(light * 100);
    expect(rainRate(0.5)).toBeGreaterThan(rainRate(0.1));
  });

  it("lands rain on the floor as a splash that then goes", () => {
    const sim = run(newSimulation(), 2000, only({ rain: 0.5 }));
    const splashes = sim.particles.filter(({ kind }) => kind === "splash");
    expect(splashes.length).toBeGreaterThan(0);
    expect(splashes.every(({ h }) => h === 0)).toBe(true);
    run(sim, 2000, only({}));
    expect(sim.particles).toHaveLength(0);
  });

  it("settles snow, which melts away after it stops", () => {
    const sim = run(newSimulation(), 5000, only({ snow: 0.5 }));
    expect(sim.particles.some(({ kind }) => kind === "settled")).toBe(true);
    run(sim, 15000, only({}));
    expect(sim.particles).toHaveLength(0);
  });

  it("blows snow in gusts only above 0.6", () => {
    expect(snowWind(0.5, 1234)).toBe(0);
    const gusts = Array.from({ length: 50 }, (_, i) => snowWind(1, i * 500));
    expect(Math.max(...gusts)).toBeGreaterThan(Math.min(...gusts));
  });

  it("brings blizzard snow in from the windy side, so it still settles across the floor", () => {
    const sim = newSimulation();
    // Through gusts rising and falling
    for (const ms of [8000, 6000, 6000]) {
      run(sim, ms, only({ snow: 1 }));
      const settled = sim.particles.filter(({ kind }) => kind === "settled").map(({ x }) => x);
      const middle = settled.reduce((sum, x) => sum + x, 0) / settled.length;
      expect(settled.length).toBeGreaterThan(100);
      expect(middle).toBeGreaterThan(35);
      expect(middle).toBeLessThan(65);
    }
    // Some of what is still falling started off the windward edge
    expect(sim.particles.some(({ kind, x }) => kind === "flake" && x < 0)).toBe(true);
  });

  it("keeps sparks wandering both up and down", () => {
    const sim = run(newSimulation(), 1000, only({ sparks: 1 }));
    const before = new Map(sim.particles.map((particle) => [particle, particle.h]));
    run(sim, 1000, only({ sparks: 1 }));
    const moved = sim.particles.filter((particle) => before.has(particle)).map((p) => p.h - before.get(p)!);
    expect(moved.some((change) => change > 0)).toBe(true);
    expect(moved.some((change) => change < 0)).toBe(true);
  });

  it("holds each weather to its cap, halved in safe mode", () => {
    const full = countOf(run(newSimulation(), 3000, only({ rain: 1, sparks: 1 })).particles);
    expect(full.rain).toBeLessThanOrEqual(PARTICLE_CAPS.rain);
    expect(full.sparks).toBe(PARTICLE_CAPS.sparks);
    const safe = countOf(run(newSimulation(), 3000, only({ rain: 1, sparks: 1 }), true).particles);
    expect(safe.rain).toBeLessThanOrEqual(PARTICLE_CAPS.rain / 2);
    expect(safe.sparks).toBe(PARTICLE_CAPS.sparks / 2);
  });
});
