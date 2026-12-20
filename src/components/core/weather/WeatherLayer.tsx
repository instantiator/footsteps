import { useEffect, useRef, useState, type RefObject } from "react";
import type { FloorView, MaskSize } from "../../camera/FloorGeometry";
import { WEATHER_TYPES } from "../../../entities/data/scenes/GameWeatherData";
import { useSafeMotion } from "../Photosensitivity";
import { drawWeather } from "./WeatherDraw";
import { wallsIn, type SceneWalls } from "./WeatherExtent";
import {
  anyWeather,
  easeLevels,
  fieldsFor,
  frameStep,
  layerOf,
  noLevels,
  weatherZIndexes,
  useFloorScale,
  type ShownWeather,
  type WeatherLevels,
} from "./WeatherLayers";
import { smokeHeight2D, smokeMetres } from "./WeatherProfiles";
import type { FloorScale } from "../../camera/FloorSize";
import { newSimulation, step, type Particle, type WeatherSimulation } from "./WeatherParticles";

/** How often the scene's walls are looked up again, as templates can change, in milliseconds. */
const WALLS_EVERY_MS = 500;

/** Sizes a canvas to its box, one canvas pixel to a CSS pixel; true if it changed. */
const fitCanvas = (canvas: HTMLCanvasElement, { width, height }: MaskSize): boolean => {
  if (canvas.width === width && canvas.height === height) return false;
  [canvas.width, canvas.height] = [width, height];
  return true;
};

/** Whether nothing is left to draw: no weather asked for, all faded, and every particle gone. */
const finished = (weather: ShownWeather, levels: WeatherLevels, particles: Particle[]) =>
  !anyWeather(weather) && particles.length === 0 && WEATHER_TYPES.every((type) => levels[type] <= 0);

/** What the weather loop reads each frame. */
interface WeatherLoop {
  /** The weather asked for now. */
  weather: RefObject<ShownWeather>;
  /** The canvases, back to front. */
  canvases: RefObject<(HTMLCanvasElement | null)[]>;
  /** The floor a 2.5D scene is fitted to; undefined in a 2D scene. */
  floor: FloorView | undefined;
  /** Whether flashing is kept gentle and particles thinned. */
  safe: boolean;
  /** Person-scale sizes in floor units, for how high smoke reaches. */
  scale: FloorScale;
}

/** What carries from one frame of the loop to the next. */
interface LoopState {
  /** The canvases' contexts, back to front, asked for once as the loop starts. */
  contexts: CanvasRenderingContext2D[];
  /** The particles. */
  sim: WeatherSimulation;
  /** Each weather's intensity as drawn. */
  levels: WeatherLevels;
  /** The scene's walls, and when they were last looked up. */
  walls: { at: number; found: SceneWalls };
}

/** Runs and draws one frame of the weather, `ms` after the last. */
const runFrame = (loop: WeatherLoop, state: LoopState, now: number, ms: number) => {
  const { weather, floor, safe } = loop;
  const { contexts } = state;
  const elements = contexts.map(({ canvas }) => canvas);
  const parent = elements[0]?.parentElement;
  if (!parent) return;
  const size = { width: parent.clientWidth, height: parent.clientHeight };
  elements.forEach((canvas) => fitCanvas(canvas, size));
  if (now - state.walls.at > WALLS_EVERY_MS) {
    state.walls = { at: now, found: wallsIn(parent.closest("#game-viewport") ?? parent) };
  }
  const fields = fieldsFor(weather.current, { floor, size, walls: state.walls.found });
  easeLevels(state.levels, weather.current, ms);
  step(state.sim, ms, state.levels, { fields, safe });
  const { sim, levels } = state;
  drawWeather({
    contexts,
    layerOf: layerOf(floor !== undefined),
    view: fields.rain,
    particles: sim.particles,
    levels,
    safe,
    time: sim.time,
    smokeHeight: floor ? smokeMetres(levels.smoke) * loop.scale.metre : smokeHeight2D(levels.smoke),
  });
};

/** Runs the weather each animation frame while `running`, and calls `onFinished` once there is nothing left to draw. */
const useWeatherLoop = (running: boolean, loop: WeatherLoop, onFinished: () => void) => {
  const { weather, canvases, floor, safe, scale } = loop;
  useEffect(() => {
    if (!running) return;
    const contexts = canvases.current.filter((canvas) => canvas !== null).map((canvas) => canvas.getContext("2d"));
    // A browser that can't give every canvas a context can't draw the weather, so there's nothing to run
    const drawable = (context: CanvasRenderingContext2D | null) => context !== null;
    if (contexts.length === 0 || !contexts.every(drawable)) return;
    const state: LoopState = {
      contexts,
      sim: newSimulation(),
      levels: noLevels(),
      walls: { at: -Infinity, found: {} },
    };
    let last = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      runFrame({ weather, canvases, floor, safe, scale }, state, now, frameStep(now, last));
      last = now;
      if (finished(weather.current, state.levels, state.sim.particles)) onFinished();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, weather, canvases, floor, safe, scale, onFinished]);
};

/** Props for {@link WeatherLayer}. */
interface WeatherLayerProps {
  /** The weather the scenes shown ask for. */
  weather: ShownWeather;
  /** The floor a 2.5D scene is fitted to; undefined in a 2D scene. */
  floor: FloorView | undefined;
}

/**
 * Draws the scene's rain, snow and sparks on canvases among the players, easing each weather in and out. It stays
 * mounted after the weather stops until the last particle has gone.
 */
export default function WeatherLayer({ weather, floor }: WeatherLayerProps) {
  const weatherRef = useRef(weather);
  const canvases = useRef<(HTMLCanvasElement | null)[]>([]);
  const [shown, setShown] = useState(anyWeather(weather));
  if (anyWeather(weather) && !shown) setShown(true);
  useEffect(() => {
    weatherRef.current = weather;
  }, [weather]);
  const [hide] = useState(() => () => setShown(false));
  const loop = { weather: weatherRef, canvases, floor, safe: useSafeMotion(), scale: useFloorScale() };
  useWeatherLoop(shown, loop, hide);
  if (!shown) return null;
  return (
    <>
      {weatherZIndexes(floor !== undefined).map((zIndex, index) => (
        <canvas
          key={index}
          ref={(canvas) => {
            canvases.current[index] = canvas;
          }}
          className="weatherLayer"
          style={{ zIndex }}
          aria-hidden
        />
      ))}
    </>
  );
}
