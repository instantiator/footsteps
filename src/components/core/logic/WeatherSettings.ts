import {
  WEATHER_TYPES,
  type GameWeatherData,
  type GameWeatherType,
  type ResolvedWeather,
} from "../../../entities/data/scenes/GameWeatherData";
import type { GameSession, GameState, SceneScope } from "../../../entities/state/GameState";
import { isDefined } from "../../../util/ObjectUtils";
import { calcOverviewScene, getSceneSlots, overviewScope, resolveResets, showsOverview } from "./RenderDataUtils";
import { sceneRun } from "./GameStateUtils";

/** How long weather takes to ease to a new intensity, unless it says otherwise. */
export const DEFAULT_WEATHER_FADE_MS = 2000;

/** A scene shown, as far as its weather goes. */
interface WeatherScene {
  /** Identifies the scene, and so what its weather actions have done. */
  scope: SceneScope;
  /** Which run of the scene this is. */
  run: number;
  /** The weather it declares. */
  weather?: GameWeatherData[];
}

/**
 * Weather as a declared entry has it. A declared intensity must be a number (the load-time check ensures it);
 * expressions are for `startWeather`, which has the scene's context to work them out in.
 */
const declared = ({ intensity, extent, fadeMs }: GameWeatherData): ResolvedWeather => ({
  intensity: typeof intensity === "number" ? intensity : 0,
  extent,
  fadeMs: fadeMs ?? DEFAULT_WEATHER_FADE_MS,
});

/** A scene's weather actions applied to the weather so far, if they were made in its current run. */
const withOverrides = (
  weather: Map<GameWeatherType, ResolvedWeather>,
  { scope, run }: WeatherScene,
  overrides: GameSession["weather"],
): void => {
  const override = overrides[scope];
  if (override?.run !== run) return;
  if (isDefined(override.clearedFadeMs)) weather.clear();
  for (const type of WEATHER_TYPES) {
    if (type in override.stopped) weather.delete(type);
    const started = override.started[type];
    if (isDefined(started)) weather.set(type, started);
  }
};

/**
 * Resolves the weather of the scenes shown, which are given broadest first (the overview, the stage, then challenges):
 * each type from the narrowest scene that declares it, then each scene's weather actions this run, in that order.
 * Weather with no intensity is left out.
 */
export const resolveWeather = (
  scenes: WeatherScene[],
  overrides: GameSession["weather"],
): Map<GameWeatherType, ResolvedWeather> => {
  const weather = new Map<GameWeatherType, ResolvedWeather>();
  for (const scene of scenes) for (const entry of scene.weather ?? []) weather.set(entry.type, declared(entry));
  for (const scene of scenes) withOverrides(weather, scene, overrides);
  for (const [type, { intensity }] of weather) if (intensity <= 0) weather.delete(type);
  return weather;
};

/** The scenes the game is showing, broadest first, with the overview behind a stage if the stage shows it. */
const shownWeatherScenes = (state: GameState): WeatherScene[] => {
  const overview = calcOverviewScene(state);
  const behind = isDefined(state.current.stageId) && showsOverview(state) && isDefined(overview) ? [overview] : [];
  const slots = [...behind.map((scene) => ({ scope: overviewScope(scene.purpose), scene })), ...getSceneSlots(state)];
  return slots.map(({ scope, scene }) => {
    const shown = resolveResets(state, scope, scene).scope;
    return { scope: shown, run: sceneRun(state, shown), weather: scene.weather };
  });
};

/** Every type off. */
const NO_WEATHER: Record<GameWeatherType, number> = {
  dark: 0,
  rain: 0,
  snow: 0,
  fog: 0,
  smoke: 0,
  stormy: 0,
  sparks: 0,
};

/** How long each type stopped or cleared in the scenes' current runs takes to fade away. */
const fadesOut = (scenes: WeatherScene[], overrides: GameSession["weather"]): Map<GameWeatherType, number> => {
  const fades = new Map<GameWeatherType, number>();
  for (const { scope, run } of scenes) {
    const override = overrides[scope];
    if (override?.run !== run) continue;
    if (isDefined(override.clearedFadeMs)) for (const type of WEATHER_TYPES) fades.set(type, override.clearedFadeMs);
    for (const [type, fadeMs] of Object.entries(override.stopped)) fades.set(type as GameWeatherType, fadeMs);
  }
  return fades;
};

/**
 * The weather of the scenes on screen, as drawn: each type's intensity, extent and fade, with types that were stopped
 * or cleared kept at intensity 0, so they fade away over the time the action gave.
 */
export const shownWeather = (state: GameState): Map<GameWeatherType, ResolvedWeather> => {
  const scenes = shownWeatherScenes(state);
  const weather = resolveWeather(scenes, state.session.weather);
  for (const [type, fadeMs] of fadesOut(scenes, state.session.weather)) {
    if (!weather.has(type)) weather.set(type, { intensity: 0, fadeMs });
  }
  return weather;
};

/** The weather on screen as `game.weather` has it: every type, 0 when off, otherwise its intensity. */
export const weatherLevels = (state: GameState): Record<GameWeatherType, number> => {
  const weather = resolveWeather(shownWeatherScenes(state), state.session.weather);
  return { ...NO_WEATHER, ...Object.fromEntries([...weather].map(([type, { intensity }]) => [type, intensity])) };
};
