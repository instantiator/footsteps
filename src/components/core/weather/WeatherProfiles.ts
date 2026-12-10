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
  /** Smoke puffs drifting on the floor. */
  smoke: 250,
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

/** How many smoke puffs drift on the floor at once. */
export const smokeCount = (intensity: number): number => Math.round(PARTICLE_CAPS.smoke * Math.min(1, intensity * 1.5));

/** How long a smoke puff lives, in milliseconds: from the first to the second. */
export const SMOKE_LIFE_MS = [6000, 12000] as const;

/** How high smoke reaches, in metres: ankle height (0.1 m) at 0.5, shin height (0.35 m) at 1. */
export const smokeMetres = (intensity: number): number =>
  intensity <= 0.5 ? 0.2 * intensity : 0.1 + (intensity - 0.5) * 0.5;

/** How high smoke reaches in a 2D scene, in % of its height: 4% at 0.5, 12% at 1. */
export const smokeHeight2D = (intensity: number): number =>
  intensity <= 0.5 ? 8 * intensity : 4 + (intensity - 0.5) * 16;

/** How opaque the thickest smoke is. */
export const smokeOpacity = (intensity: number): number => Math.min(1, 0.35 + 0.5 * intensity);

/** Points on the fog's table: intensity, and how far players see, as a fraction of the floor's diagonal. */
const FOG_CLEAR: [number, number][] = [
  [0, 1.2],
  [0.2, 0.9],
  [0.4, 0.66],
  [0.6, 0.33],
  [0.8, 0.1],
  [1, 0],
];

/** How far players see through fog of war, as a fraction of the floor's diagonal, between the table's points. */
export const fogClearRadius = (intensity: number): number => {
  const upper = FOG_CLEAR.findIndex(([at]) => at >= intensity);
  if (upper <= 0) return FOG_CLEAR[Math.max(upper, 0)][1];
  const [[x0, y0], [x1, y1]] = [FOG_CLEAR[upper - 1], FOG_CLEAR[upper]];
  return y0 + ((y1 - y0) * (intensity - x0)) / (x1 - x0);
};

/** How much of the fog is taken off the players themselves: all of it until 0.8, half at 1, so they show dimly. */
export const fogPlayerClear = (intensity: number): number =>
  intensity <= 0.8 ? 1 : 1 - ((intensity - 0.8) / 0.2) * 0.5;

/** How thick the fog is where players can't see: building up to full by 0.2. */
export const fogOpacity = (intensity: number): number => Math.min(1, intensity / 0.2) * 0.93;

/** How dark the scene is: black at 1. Safe mode lightens it, as it has fewer flashes of lightning to see by. */
export const darkness = (intensity: number, safe: boolean): number => intensity * (safe ? 0.6 : 1);

/** How lightning flashes: the least time between flashes, the ramp up and fade down, and how white the peak is. */
export interface FlashStyle {
  /** The least time between flashes, in milliseconds. */
  minGapMs: number;
  /** How long a flash takes to brighten, in milliseconds. */
  rampMs: number;
  /** How long it takes to fade, in milliseconds. */
  fadeMs: number;
  /** How white the screen goes at the peak, as an alpha. */
  peak: number;
}

/** Lightning as most players see it: at most one flash a second, a quick soft ramp, a bright wash. */
const FLASH: FlashStyle = { minGapMs: 1000, rampMs: 60, fadeMs: 260, peak: 0.55 };

/** Lightning in safe mode: at least 4 s apart, slow to brighten and fade, and a gentle peak. */
const SAFE_FLASH: FlashStyle = { minGapMs: 4000, rampMs: 600, fadeMs: 900, peak: 0.2 };

/** How lightning flashes, in or out of safe mode. */
export const flashStyle = (safe: boolean): FlashStyle => (safe ? SAFE_FLASH : FLASH);

/** The average wait between flashes at intensity 1, beyond the least gap, in milliseconds. */
const FLASH_WAIT_MS = 2500;

/**
 * How long from one flash to the next: the style's least gap, then a wait drawn from `jitter` (0 to 1) as storms do,
 * mostly short with now and then a long lull, averaging 2.5 s at intensity 1 and longer as it drops, and at most three
 * times its average.
 */
export const flashGapMs = (intensity: number, safe: boolean, jitter: number): number =>
  flashStyle(safe).minGapMs + (FLASH_WAIT_MS / Math.max(intensity, 0.01)) * -Math.log(1 - Math.min(jitter, 0.95));

/** How bright a flash is `ms` after it began, from 0 to 1: up over the ramp, then down over the fade. */
export const flashAt = (ms: number, { rampMs, fadeMs }: FlashStyle): number => {
  if (ms < 0 || ms > rampMs + fadeMs) return 0;
  return ms < rampMs ? ms / rampMs : 1 - (ms - rampMs) / fadeMs;
};

/** A storm's lightning: when the last flash began, and its draw of the jitter for the gap to the next. */
export interface Lightning {
  /** When the last flash began, in milliseconds. */
  began: number;
  /** The gap's jitter, from 0 to 1, drawn at each flash. */
  jitter: number;
}

/**
 * How bright the lightning is at `now`, from 0 to 1, starting a flash once the gap since the last one has passed. The
 * gap follows the storm's intensity as it is now, so a storm easing in flashes sooner as it builds.
 */
export const lightningAt = (
  lightning: Lightning,
  { level, safe }: { level: number; safe: boolean },
  now: number,
  random: () => number,
): number => {
  if (level > 0 && now - lightning.began >= flashGapMs(level, safe, lightning.jitter)) {
    lightning.began = now;
    lightning.jitter = random();
  }
  return flashAt(now - lightning.began, flashStyle(safe)) * Math.min(1, level * 2);
};
