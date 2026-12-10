import type { Point } from "../../../vision/VisionTypes";
import {
  GROUNDED_CAPS,
  PARTICLE_CAPS,
  RAIN_SLANT,
  SAFE_PARTICLE_SCALE,
  SNOW_SETTLED_MS,
  SMOKE_LIFE_MS,
  SNOW_SPEED,
  SPARK_LIFE_MS,
  SPLASH_MS,
  rainRate,
  rainSpeed,
  snowRate,
  snowWind,
  smokeCount,
  sparkCount,
} from "./WeatherProfiles";

/** The weather kinds drawn as particles. */
export type ParticleWeather = keyof typeof PARTICLE_CAPS;

/** What a particle is now: a falling drop or its splash, a falling or settled flake, a floating spark, or a smoke puff. */
type ParticleKind = "drop" | "splash" | "flake" | "settled" | "spark" | "puff";

/** The weather each airborne kind of particle belongs to, for its cap. Splashes and settled snow have their own. */
const WEATHER_OF: Partial<Record<ParticleKind, ParticleWeather>> = {
  drop: "rain",
  flake: "snow",
  spark: "sparks",
  puff: "smoke",
};

/**
 * One particle, at floor point (x, y) and height h above it. Speeds are per second; `vh` is downward for rain and
 * snow. In 2.5D, y is the depth; in 2D, the scene's height.
 */
export interface Particle {
  /** What it is now. */
  kind: ParticleKind;
  /** Across the floor. */
  x: number;
  /** Into the floor. */
  y: number;
  /** Above the floor. */
  h: number;
  /** Speed across. */
  vx: number;
  /** Speed into the floor. */
  vy: number;
  /** Speed falling (rising when negative). */
  vh: number;
  /** Milliseconds in its current kind. */
  age: number;
  /** Milliseconds it lasts in its current kind; Infinity while falling. */
  life: number;
  /** Its size, relative to its kind's average. */
  size: number;
  /** A spark's hue in degrees, or a flake's wobble phase. */
  hue: number;
  /** In 2D, whether it is drawn in front of the players. */
  near: boolean;
}

/** Where weather can fall, as the simulation needs to know it. */
export interface WeatherField {
  /** A random point on the floor inside the weather's area, or undefined if none could be found. */
  landing: (random: () => number) => Point | undefined;
  /** How high above a floor point the top of the screen is. */
  topAt: (point: Point) => number;
}

/** The particles in play, and what carries over between steps. */
export interface WeatherSimulation {
  /** Every particle. */
  particles: Particle[];
  /** Milliseconds simulated, which sets where gusts are. */
  time: number;
  /** Fractions of a particle owed to each kind, so slow rates still spawn. */
  owed: Record<ParticleWeather, number>;
}

/** A simulation with nothing in it. */
export const newSimulation = (): WeatherSimulation => ({
  particles: [],
  time: 0,
  owed: { rain: 0, snow: 0, sparks: 0, smoke: 0 },
});

/** The intensity of each particle weather now, 0 when off. */
export type ParticleLevels = Record<ParticleWeather, number>;

/** What a step runs against. */
export interface StepContext {
  /** Where each weather can fall, as each has its own extent. */
  fields: Record<ParticleWeather, WeatherField>;
  /** A source of numbers in [0, 1); tests pass a seeded one to repeat a run. */
  random?: () => number;
  /** Whether safe mode halves the numbers of particles. */
  safe?: boolean;
}

/** A step's context with its defaults filled in. */
type Resolved = Required<StepContext>;

/** A number between `from` and `to`. */
const between = (random: () => number, from: number, to: number) => from + (to - from) * random();

/** How far a spark's speed wanders each second, and the most it may reach. */
const SPARK_WANDER = 12;
const SPARK_MAX_SPEED = 6;

/**
 * A new particle of a kind, landing at (or floating above) a floor point. Rain and snow start upwind of where they
 * land, so a slant or a wind brings them in from that side rather than sweeping the fall aside.
 */
const spawn = (
  kind: "drop" | "flake" | "spark" | "puff",
  at: Point,
  level: number,
  { field, random, time }: { field: WeatherField; random: () => number; time: number },
) => {
  const top = field.topAt(at);
  const particle: Particle = {
    kind,
    ...at,
    h: top,
    vx: 0,
    vy: 0,
    vh: 0,
    age: 0,
    life: Infinity,
    size: 1,
    hue: 0,
    near: random() < 0.3,
  };
  if (kind === "drop") {
    particle.vh = rainSpeed(level) * between(random, 0.9, 1.1);
    particle.vx = particle.vh * RAIN_SLANT;
    particle.x -= particle.vx * (top / particle.vh);
    particle.size = between(random, 0.7, 1.3);
  } else if (kind === "flake") {
    particle.vh = SNOW_SPEED * between(random, 0.5, 1.5);
    // The wind is known ahead, so a flake starts by as much as the wind halfway down will blow it on its way
    const fall = top / particle.vh;
    particle.x -= snowWind(level, time + fall * 500) * fall;
    particle.size = between(random, 0.5, 1.5);
    particle.hue = random() * Math.PI * 2;
  } else if (kind === "puff") {
    Object.assign(particle, { h: 0, vx: between(random, -1.5, 1.5), vy: between(random, -1, 1), near: random() < 0.5 });
    particle.life = between(random, ...SMOKE_LIFE_MS);
    particle.size = between(random, 0.7, 1.4);
  } else {
    particle.h = top * between(random, 0.05, 0.85);
    particle.life = between(random, ...SPARK_LIFE_MS);
    particle.size = between(random, 0.5, 2);
    particle.hue = between(random, 30, 50);
  }
  return particle;
};

/** Moves a particle on by `seconds`; false once it has gone. */
const advance = (particle: Particle, seconds: number, wind: number, random: () => number): boolean => {
  particle.age += seconds * 1000;
  switch (particle.kind) {
    case "drop":
      particle.x += particle.vx * seconds;
      particle.h -= particle.vh * seconds;
      if (particle.h <= 0) Object.assign(particle, { kind: "splash", h: 0, age: 0, life: SPLASH_MS });
      return true;
    case "flake":
      particle.x += (wind + Math.sin(particle.age / 600 + particle.hue) * 3) * seconds;
      particle.h -= particle.vh * seconds;
      if (particle.h <= 0)
        Object.assign(particle, { kind: "settled", h: 0, age: 0, life: between(random, ...SNOW_SETTLED_MS) });
      return true;
    case "spark": {
      const wander = (speed: number) =>
        Math.max(-SPARK_MAX_SPEED, Math.min(SPARK_MAX_SPEED, speed + (random() - 0.5) * SPARK_WANDER * seconds));
      [particle.vx, particle.vy, particle.vh] = [wander(particle.vx), wander(particle.vy), wander(particle.vh)];
      particle.x += particle.vx * seconds;
      particle.y += particle.vy * seconds;
      particle.h = Math.max(0, particle.h - particle.vh * seconds);
      return particle.age < particle.life;
    }
    case "puff":
      particle.x += particle.vx * seconds;
      particle.y += particle.vy * seconds;
      return particle.age < particle.life;
    default:
      return particle.age < particle.life;
  }
};

/** How many of each weather's particles are in the air. */
export const countOf = (particles: Particle[]): Record<ParticleWeather, number> => {
  const counts = { rain: 0, snow: 0, sparks: 0, smoke: 0 };
  for (const { kind } of particles) {
    const weather = WEATHER_OF[kind];
    if (weather) counts[weather]++;
  }
  return counts;
};

/** Whether a particle that has moved on stays: on the ground, only while there is room for it. */
const keeps = (particle: Particle, grounded: Record<"splash" | "settled", number>, safe: boolean): boolean => {
  if (particle.kind !== "splash" && particle.kind !== "settled") return true;
  return grounded[particle.kind]++ < GROUNDED_CAPS[particle.kind] * (safe ? SAFE_PARTICLE_SCALE : 1);
};

/** Adds the particles each weather is owed this step, within its cap. */
const spawnAll = (
  sim: WeatherSimulation,
  seconds: number,
  levels: ParticleLevels,
  context: Resolved & { time: number },
) => {
  const scale = context.safe ? SAFE_PARTICLE_SCALE : 1;
  const counts = countOf(sim.particles);
  const add = (weather: ParticleWeather, kind: "drop" | "flake" | "spark" | "puff", wanted: number) => {
    const cap = PARTICLE_CAPS[weather] * scale;
    for (; wanted >= 1 && counts[weather] < cap; wanted--, counts[weather]++) {
      const field = context.fields[weather];
      const at = field.landing(context.random);
      if (at)
        sim.particles.push(spawn(kind, at, levels[weather], { field, random: context.random, time: context.time }));
    }
  };
  for (const [weather, kind, rate] of [
    ["rain", "drop", rainRate],
    ["snow", "flake", snowRate],
  ] as const) {
    sim.owed[weather] = levels[weather] > 0 ? sim.owed[weather] + rate(levels[weather]) * scale * seconds : 0;
    const whole = Math.floor(sim.owed[weather]);
    sim.owed[weather] -= whole;
    add(weather, kind, whole);
  }
  add("sparks", "spark", Math.round(sparkCount(levels.sparks) * scale) - counts.sparks);
  add("smoke", "puff", Math.round(smokeCount(levels.smoke) * scale) - counts.smoke);
};

/**
 * Runs the simulation on by `ms`: particles fall, splash, settle, melt and wander, and each weather spawns to match
 * its intensity. Safe mode halves the numbers.
 */
export const step = (sim: WeatherSimulation, ms: number, levels: ParticleLevels, context: StepContext): void => {
  const resolved: Resolved = { random: Math.random, safe: false, ...context };
  const seconds = ms / 1000;
  sim.time += ms;
  const wind = snowWind(levels.snow, sim.time);
  const grounded = { splash: 0, settled: 0 };
  let kept = 0;
  for (const particle of sim.particles) {
    if (advance(particle, seconds, wind, resolved.random) && keeps(particle, grounded, resolved.safe)) {
      sim.particles[kept++] = particle;
    }
  }
  sim.particles.length = kept;
  spawnAll(sim, seconds, levels, { ...resolved, time: sim.time });
};
