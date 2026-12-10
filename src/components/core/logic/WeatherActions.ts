import _ from "lodash";
import type { GameAction } from "../../../entities/data/scenes/GameSceneData";
import type {
  GameClearWeatherAction,
  GameStartWeatherAction,
  GameStopWeatherAction,
} from "../../../entities/data/scenes/GameWeatherData";
import type { GameState, SceneScope, WeatherOverride } from "../../../entities/state/GameState";
import { sceneRun } from "./GameStateUtils";
import { DEFAULT_WEATHER_FADE_MS } from "./WeatherSettings";

/** An action that changes a scene's weather. */
export type WeatherAction = GameStartWeatherAction | GameStopWeatherAction | GameClearWeatherAction;

/** Whether an action changes a scene's weather. */
export const isWeatherAction = (action: GameAction): action is WeatherAction =>
  "startWeather" in action || "stopWeather" in action || "clearWeather" in action;

/** What a scene's weather actions have done this run, or nothing if none have. */
const overrideOf = (state: GameState, scope: SceneScope): WeatherOverride => {
  const run = sceneRun(state, scope);
  const existing = state.session.weather[scope];
  return existing?.run === run ? existing : { run, stopped: {}, started: {} };
};

/** The override after a stop: the weather is no longer started, and is stopped whatever the scene declares. */
const stopped = (override: WeatherOverride, { stopWeather }: GameStopWeatherAction): WeatherOverride => {
  const { type, fadeMs } = typeof stopWeather === "string" ? { type: stopWeather, fadeMs: undefined } : stopWeather;
  return {
    ...override,
    stopped: { ...override.stopped, [type]: fadeMs ?? DEFAULT_WEATHER_FADE_MS },
    started: _.omit(override.started, type),
  };
};

/** The override after a clear: nothing is declared or started, whatever there was. */
const cleared = (override: WeatherOverride, { clearWeather }: GameClearWeatherAction): WeatherOverride => ({
  run: override.run,
  clearedFadeMs: (clearWeather === true ? undefined : clearWeather.fadeMs) ?? DEFAULT_WEATHER_FADE_MS,
  stopped: {},
  started: {},
});

/** The override after a start at `level`: the weather is started, and no longer stopped. */
const started = (
  override: WeatherOverride,
  { startWeather }: GameStartWeatherAction,
  level: number,
): WeatherOverride => {
  const { type, extent, fadeMs } = startWeather;
  return {
    ...override,
    stopped: _.omit(override.stopped, type),
    started: { ...override.started, [type]: { intensity: level, extent, fadeMs: fadeMs ?? DEFAULT_WEATHER_FADE_MS } },
  };
};

/**
 * Records a weather action in the session, for this run of the scene it was made in.
 * @param level the intensity a start has now, 0 to 1
 */
export const applyWeatherAction = (
  state: GameState,
  scope: SceneScope,
  action: WeatherAction,
  level = 0,
): GameState => {
  const override = overrideOf(state, scope);
  const next =
    "startWeather" in action
      ? started(override, action, level)
      : "stopWeather" in action
        ? stopped(override, action)
        : cleared(override, action);
  return { ...state, session: { ...state.session, weather: { ...state.session.weather, [scope]: next } } };
};
