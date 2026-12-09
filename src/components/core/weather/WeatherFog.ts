import type { Point } from "../../../vision/VisionTypes";
import { fogClearRadius, fogOpacity, fogPlayerClear } from "./WeatherProfiles";
import type { WeatherView } from "./WeatherView";

/** How fog of war is drawn this frame. */
export interface FogFrame {
  /** The fog's intensity. */
  level: number;
  /** Maps floor points (2.5D) or scene percentages (2D) to the screen. */
  view: WeatherView;
  /** Whether the scene is 2.5D, so clear areas lie on the floor. */
  is25D: boolean;
  /** Where each player stands, as `view` takes points. */
  players: Point[];
  /** How tall a player is: floor units in 2.5D, % of the scene's height in 2D. */
  personHeight: number;
  /** Milliseconds since the fog began, so its smoke drifts. */
  time: number;
}

/** How many soft swirls of smoke drift through the fog, so it isn't a flat colour. */
const SWIRLS = 24;

/** How far back a clear area may reach, in floor units, so its far edge stays in front of the horizon. */
const MAX_CLEAR_BACK = 400;

/** A soft ellipse of fog taken away: `clear` of it at the centre, none at the edge. */
const clearEllipse = (context: CanvasRenderingContext2D, centre: Point, [rx, ry]: [number, number], clear: number) => {
  if (!(rx > 0 && ry > 0) || clear <= 0) return;
  context.save();
  context.translate(centre.x, centre.y);
  context.scale(rx, ry);
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, `rgba(0, 0, 0, ${clear})`);
  gradient.addColorStop(0.55, `rgba(0, 0, 0, ${clear * 0.85})`);
  gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
  context.fillStyle = gradient;
  context.beginPath();
  context.arc(0, 0, 1, 0, Math.PI * 2);
  context.fill();
  context.restore();
};

/** The ellipse a circle of `radius` on the floor around a point appears as, centred where the point appears. */
const floorEllipse = (view: WeatherView, { x, y }: Point, radius: number): [Point, [number, number]] => {
  const centre = view.project(x, y, 0);
  const [left, right] = [view.project(x - radius, y, 0), view.project(x + radius, y, 0)];
  const [back, front] = [view.project(x, Math.max(y - radius, -MAX_CLEAR_BACK), 0), view.project(x, y + radius, 0)];
  return [centre, [Math.abs(right.x - left.x) / 2, Math.abs(front.y - back.y) / 2]];
};

/** The dark smoke itself: a near-black wash with slow, slightly lighter swirls through it. */
const drawSmoke = (context: CanvasRenderingContext2D, { level, time }: FogFrame) => {
  const { width, height } = context.canvas;
  const opacity = fogOpacity(level);
  context.fillStyle = `rgba(12, 12, 16, ${opacity})`;
  context.fillRect(0, 0, width, height);
  for (let swirl = 0; swirl < SWIRLS; swirl++) {
    const drift = time * 0.000012 * (1 + (swirl % 3));
    const x = (((swirl * 0.37 + drift) % 1) + 1) % 1;
    const y = (((swirl * 0.61 + Math.sin(drift * 3 + swirl) * 0.1) % 1) + 1) % 1;
    const radius = (0.12 + (swirl % 5) * 0.04) * width;
    const gradient = context.createRadialGradient(x * width, y * height, 0, x * width, y * height, radius);
    gradient.addColorStop(0, `rgba(60, 60, 66, ${0.14 * opacity})`);
    gradient.addColorStop(1, "rgba(60, 60, 66, 0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
  }
};

/**
 * Draws fog of war: dark smoke over the scene, cleared around each player, on the floor near them and over the player
 * themselves, which the thickest fog only half clears.
 */
export const drawFog = (context: CanvasRenderingContext2D, frame: FogFrame): void => {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  if (frame.level <= 0) return;
  drawSmoke(context, frame);
  const { level, view, is25D, players, personHeight } = frame;
  const radius = fogClearRadius(level) * (is25D ? Math.SQRT2 * 100 : Math.hypot(100, (100 * height) / width));
  context.globalCompositeOperation = "destination-out";
  for (const point of players) {
    const [centre, radii] = is25D
      ? floorEllipse(view, point, radius)
      : [view.project(point.x, point.y, 0), [(radius / 100) * width, (radius / 100) * width] as [number, number]];
    clearEllipse(context, centre, radii, 1);
    const top = view.project(point.x, point.y, personHeight);
    const body = Math.max(1, centre.y - top.y);
    clearEllipse(context, { x: centre.x, y: centre.y - body / 2 }, [body * 0.4, body * 0.65], fogPlayerClear(level));
  }
  context.globalCompositeOperation = "source-over";
};
