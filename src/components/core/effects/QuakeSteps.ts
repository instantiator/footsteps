import type { ScreenPoint } from "./EffectTargets";

/** How far an item is shaken at some point in a quake, as a % of the scene. */
export interface QuakeStep extends ScreenPoint {
  /** How far through the quake this is (0–1). */
  offset: number;
}

/** What {@link quakeSteps} works from. */
interface QuakeShape {
  dx: number;
  dy: number;
  /** How many times to shake there and back. */
  cycles: number;
  /** How much of `dx` and `dy` apply at each point through the quake (0–1). */
  strength: (progress: number) => number;
  /** A random number from 0 to 1. */
  random?: () => number;
}

/** A shake's size each way, as a fraction of its full size, so they don't all look alike. */
const shakeSize = (random: () => number): number => (0.6 + 0.4 * random()) * (random() < 0.5 ? -1 : 1);

/**
 * The steps of a quake: each cycle goes one way, then the other, then back to the middle.
 * @returns steps from rest to rest
 */
export const quakeSteps = ({ dx, dy, cycles, strength, random = Math.random }: QuakeShape): QuakeStep[] => {
  const steps: QuakeStep[] = [{ offset: 0, x: 0, y: 0 }];
  for (let cycle = 0; cycle < cycles; cycle++) {
    const [sizeX, sizeY] = [shakeSize(random), shakeSize(random)];
    const out = (cycle + 0.25) / cycles;
    const back = (cycle + 0.75) / cycles;
    steps.push(
      { offset: out, x: dx * sizeX * strength(out), y: dy * sizeY * strength(out) },
      { offset: back, x: -dx * sizeX * strength(back), y: -dy * sizeY * strength(back) },
      { offset: (cycle + 1) / cycles, x: 0, y: 0 },
    );
  }
  return steps;
};

/**
 * How much of a quake's strength its ramps allow at each point through it (0–1): rising over `rampInMs` from its
 * start, and falling over `rampOutMs` to its end.
 */
export const quakeRamp =
  (rampInMs = 0, rampOutMs = 0, durationMs: number) =>
  (progress: number): number => {
    const ms = progress * durationMs;
    const rising = rampInMs > 0 ? ms / rampInMs : 1;
    const falling = rampOutMs > 0 ? (durationMs - ms) / rampOutMs : 1;
    return Math.max(0, Math.min(1, rising, falling));
  };
