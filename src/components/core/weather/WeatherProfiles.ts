/**
 * How each kind of weather looks at a given intensity, as pure functions from intensity (0–1) to what the simulation
 * and drawing need. `ponytail:` hand-tuned numbers; tune them at a camera session.
 *
 * Heights and speeds are in floor units (a hundredth of the floor's width) in 2.5D, and % of the scene's height in 2D.
 */

/** The most particles of each weather in the air at once. */
export const PARTICLE_CAPS = {
  /** Falling raindrops. */
  rain: 1500,
  /** Falling snowflakes. */
  snow: 1500,
  /** Floating sparks. */
  sparks: 250,
} as const;

/** The most splashes and settled flakes on the ground at once; more vanish as they land. */
export const GROUNDED_CAPS = {
  /** Raindrops splashing. */
  splash: 400,
  /** Snowflakes melting on the ground. */
  settled: 800,
} as const;

/** What safe mode multiplies particle numbers by. */
export const SAFE_PARTICLE_SCALE = 0.5;

/** Raindrops started per second: occasional drops at 0.1, light rain at 0.5, a downpour at 1. */
export const rainRate = (intensity: number): number => 1200 * intensity ** 3;

/** How fast a raindrop falls; heavier rain falls faster. */
export const rainSpeed = (intensity: number): number => 100 + 50 * intensity;

/** How far rain drifts sideways for each unit it falls: an angle of about 10°. */
export const RAIN_SLANT = Math.tan((10 * Math.PI) / 180);

/** How long a splash shows, in milliseconds. */
export const SPLASH_MS = 200;

/** Snowflakes started per second: steady at 0.3, a Christmas card at 0.5, a blizzard at 1. */
export const snowRate = (intensity: number): number => 300 * intensity ** 1.5;

/** How fast a snowflake of average speed falls. Each flake falls at between half and one and a half times this. */
export const SNOW_SPEED = 20;

/** How long a settled flake takes to melt away, in milliseconds: from the first to the second. */
export const SNOW_SETTLED_MS = [4000, 10000] as const;

/**
 * The wind blowing snow sideways at time `ms`: none up to 0.6, gusts above it, strong gusts above 0.8. Two slow waves
 * multiplied make gusts that build and die away every few seconds.
 */
export const snowWind = (intensity: number, ms: number): number => {
  if (intensity <= 0.6) return 0;
  const strength = intensity <= 0.8 ? ((intensity - 0.6) / 0.2) * 25 : 25 + ((intensity - 0.8) / 0.2) * 45;
  const gust = (0.5 + 0.5 * Math.sin(ms / 2600)) * (0.5 + 0.5 * Math.sin(ms / 4100 + 1));
  return strength * gust;
};

/** How white the screen goes in a near whiteout, as an alpha: only towards intensity 1. */
export const snowWhiteout = (intensity: number): number => Math.max(0, (intensity - 0.85) / 0.15) * 0.6;

/** How many sparks float at once: dust in a sunbeam at 0.5, a swarm of fireflies at 1. */
export const sparkCount = (intensity: number): number => Math.round(PARTICLE_CAPS.sparks * intensity);

/** How long a spark lives, in milliseconds: from the first to the second. */
export const SPARK_LIFE_MS = [3000, 8000] as const;

/** How many times a second a spark twinkles; slower in safe mode. */
export const sparkTwinkle = (safe: boolean): number => (safe ? 0.3 : 1.5);
