import type { Particle, ParticleLevels } from "./WeatherParticles";
import { smokeOpacity, snowWhiteout, sparkTwinkle } from "./WeatherProfiles";
import type { Projected, WeatherView } from "./WeatherView";

/** A particle with where it appears this frame. */
type Placed = { particle: Particle } & Projected;

/** How a frame is drawn: into which canvases, how each particle picks one, and the weather's state. */
export interface WeatherFrame {
  /** The canvases' contexts, back to front. */
  contexts: CanvasRenderingContext2D[];
  /** Which canvas a particle is drawn on. */
  layerOf: (particle: Particle) => number;
  /** Maps the weather to the screen. */
  view: WeatherView;
  /** The particles to draw. */
  particles: Particle[];
  /** Each weather's intensity now. */
  levels: ParticleLevels;
  /** How high smoke reaches, in the view's units of height. */
  smokeHeight: number;
  /** Whether flashing is kept gentle. */
  safe: boolean;
  /** Milliseconds simulated, for twinkling. */
  time: number;
}

/** A soft glowing dot, drawn once per hue band and stamped for every spark. */
const glowSprites = new Map<number, HTMLCanvasElement | null>();

/** The glow sprite for a hue, rounded to 10°; null where canvases can't be drawn on. */
const glowFor = (hue: number): HTMLCanvasElement | null => {
  const key = Math.round(hue / 10) * 10;
  if (glowSprites.has(key)) return glowSprites.get(key) ?? null;
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 32;
  const context = sprite.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, `hsla(${key}, 100%, 85%, 1)`);
    gradient.addColorStop(0.25, `hsla(${key}, 100%, 60%, 0.6)`);
    gradient.addColorStop(1, `hsla(${key}, 100%, 50%, 0)`);
    context.fillStyle = gradient;
    context.fillRect(0, 0, 32, 32);
  }
  glowSprites.set(key, context ? sprite : null);
  return context ? sprite : null;
};

/** Rain streaks, from each drop's head back up the way it came. */
const drawDrops = (context: CanvasRenderingContext2D, drops: Placed[], rain: number) => {
  if (drops.length === 0) return;
  context.beginPath();
  let width = 0;
  for (const { particle, x, y, unit } of drops) {
    const length = (3 + 5 * rain) * particle.size;
    context.moveTo(x, y);
    context.lineTo(x - (particle.vx / particle.vh) * length * unit, y - length * unit);
    width += unit;
  }
  context.lineWidth = Math.max(1, (width / drops.length) * 0.12);
  context.strokeStyle = "rgba(200, 212, 235, 0.55)";
  context.stroke();
};

/** Splashes: a small crown that widens and fades. */
const drawSplashes = (context: CanvasRenderingContext2D, splashes: Placed[]) => {
  for (const { particle, x, y, unit } of splashes) {
    const done = particle.age / particle.life;
    const radius = unit * (0.3 + 0.7 * done);
    context.beginPath();
    context.ellipse(x, y, radius, radius * 0.4, 0, Math.PI, Math.PI * 2);
    context.strokeStyle = `rgba(210, 222, 240, ${0.5 * (1 - done)})`;
    context.lineWidth = Math.max(1, unit * 0.1);
    context.stroke();
  }
};

/** Snowflakes, falling or settled, settled ones shrinking as they melt. */
const drawFlakes = (context: CanvasRenderingContext2D, flakes: Placed[]) => {
  if (flakes.length === 0) return;
  context.beginPath();
  for (const { particle, x, y, unit } of flakes) {
    const melt = particle.kind === "settled" ? 1 - particle.age / particle.life : 1;
    const radius = Math.max(0.5, unit * 0.18 * particle.size * melt);
    context.moveTo(x + radius, y);
    context.arc(x, y, radius, 0, Math.PI * 2);
  }
  context.fillStyle = "rgba(255, 255, 255, 0.9)";
  context.fill();
};

/** Sparks: glowing dots that fade in and out over their lives and twinkle, added to what is behind them. */
const drawSparks = (context: CanvasRenderingContext2D, sparks: Placed[], { safe, time }: WeatherFrame) => {
  const twinkle = (sparkTwinkle(safe) * Math.PI * 2) / 1000;
  context.globalCompositeOperation = "lighter";
  for (const { particle, x, y, unit } of sparks) {
    const sprite = glowFor(particle.hue);
    if (!sprite) continue;
    const life = particle.age / particle.life;
    const fade = Math.min(1, life * 5, (1 - life) * 5);
    context.globalAlpha = fade * (0.65 + 0.35 * Math.sin(time * twinkle + particle.hue));
    const radius = Math.max(2, unit * 0.4 * particle.size);
    context.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  }
  context.globalAlpha = 1;
  context.globalCompositeOperation = "source-over";
};

/** A soft grey puff, drawn once and stretched for every puff of smoke; null where canvases can't be drawn on. */
let puffSprite: HTMLCanvasElement | null | undefined;

/** The puff sprite, drawn the first time it is needed. */
const puffFor = (): HTMLCanvasElement | null => {
  if (puffSprite !== undefined) return puffSprite;
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 64;
  const context = sprite.getContext("2d");
  if (context) {
    const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, "rgba(190, 192, 196, 0.9)");
    gradient.addColorStop(0.6, "rgba(170, 172, 178, 0.45)");
    gradient.addColorStop(1, "rgba(160, 162, 168, 0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
  }
  puffSprite = context ? sprite : null;
  return puffSprite;
};

/** How wide a puff is, in floor units (2.5D) or % of the scene's height (2D), at its average size. */
const PUFF_RADIUS = 12;

/** Smoke: wide, low puffs that hug the floor up to the smoke's height, fading in and out over their lives. */
const drawPuffs = (context: CanvasRenderingContext2D, puffs: Placed[], { levels, smokeHeight }: WeatherFrame) => {
  const sprite = puffFor();
  if (!sprite || puffs.length === 0) return;
  const opacity = smokeOpacity(levels.smoke);
  for (const { particle, x, y, unit } of puffs) {
    const life = particle.age / particle.life;
    context.globalAlpha = opacity * 0.45 * Math.min(1, life * 4, (1 - life) * 4);
    const [across, up] = [PUFF_RADIUS * particle.size * unit, smokeHeight * unit];
    context.drawImage(sprite, x - across, y - up, across * 2, up * 1.3);
  }
  context.globalAlpha = 1;
};

/** Each layer's particles, by kind, placed on screen. */
const placeAll = ({ particles, view, layerOf, contexts }: WeatherFrame) => {
  const layers = contexts.map(() => ({
    drops: [] as Placed[],
    splashes: [] as Placed[],
    flakes: [] as Placed[],
    sparks: [] as Placed[],
    puffs: [] as Placed[],
  }));
  for (const particle of particles) {
    const placed = { particle, ...view.project(particle.x, particle.y, particle.h) };
    const layer = layers[layerOf(particle)];
    if (particle.kind === "drop") layer.drops.push(placed);
    else if (particle.kind === "splash") layer.splashes.push(placed);
    else if (particle.kind === "spark") layer.sparks.push(placed);
    else if (particle.kind === "puff") layer.puffs.push(placed);
    else layer.flakes.push(placed);
  }
  return layers;
};

/** Draws a frame of particle weather: each canvas cleared, then its rain, snow and sparks; a whiteout over the front. */
export const drawWeather = (frame: WeatherFrame): void => {
  const layers = placeAll(frame);
  frame.contexts.forEach((context, index) => {
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    const { drops, splashes, flakes, sparks, puffs } = layers[index];
    drawPuffs(context, puffs, frame);
    drawDrops(context, drops, frame.levels.rain);
    drawSplashes(context, splashes);
    drawFlakes(context, flakes);
    drawSparks(context, sparks, frame);
  });
  const whiteout = snowWhiteout(frame.levels.snow);
  const front = frame.contexts.at(-1);
  if (whiteout > 0 && front) {
    front.fillStyle = `rgba(245, 248, 255, ${whiteout})`;
    front.fillRect(0, 0, front.canvas.width, front.canvas.height);
  }
};
