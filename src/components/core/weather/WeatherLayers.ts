import { useMemo } from "react";
import { chosenFloorSize } from "../../camera/FloorCalibration";
import { floorScale, type FloorScale } from "../../camera/FloorSize";
import useAppConfig from "../../../providers/AppConfigHook";
import type { FloorView, MaskSize } from "../../camera/FloorGeometry";
import { depthZIndex, UNSORTED_PLAYER_Z_INDEX } from "../../camera/PlayerPosition";
import {
  WEATHER_TYPES,
  type GameWeatherType,
  type ResolvedWeather,
} from "../../../entities/data/scenes/GameWeatherData";
import { DEFAULT_WEATHER_FADE_MS } from "../logic/WeatherSettings";
import { weatherArea, type SceneWalls } from "./WeatherExtent";
import type { Particle, ParticleWeather } from "./WeatherParticles";
import { view25D, view2D, type WeatherView } from "./WeatherView";

/** The weather shown, by type. */
export type ShownWeather = ReadonlyMap<GameWeatherType, ResolvedWeather>;

/** Each weather's intensity as drawn, easing towards what the scene asks for. */
export type WeatherLevels = Record<GameWeatherType, number>;

/** The depth bands a 2.5D scene's weather is split into, each drawn just in front of the players inside it. */
const BANDS = 5;

/** How deep each band is, in floor units. */
const BAND_DEPTH = 100 / BANDS;

/**
 * The z-index of each weather canvas, back to front, among the players in the interaction layer. In 2.5D: behind the walls
 * for weather beyond the floor's back, one per depth band, and one in front of everything for weather in front of the
 * floor. In 2D: one behind the players and one in front.
 */
export const weatherZIndexes = (is25D: boolean): number[] =>
  is25D
    ? [
        depthZIndex(0) - 2,
        ...Array.from({ length: BANDS }, (_, band) => depthZIndex(BAND_DEPTH * (band + 1))),
        depthZIndex(100) + 3,
      ]
    : [UNSORTED_PLAYER_Z_INDEX - 1, depthZIndex(100) + 3];

/** Which canvas a particle is drawn on, by its depth in 2.5D; in 2D, behind or in front of the players. */
export const layerOf =
  (is25D: boolean) =>
  ({ y, near }: Particle): number => {
    if (!is25D) return near ? 1 : 0;
    if (y < 0) return 0;
    if (y > 100) return BANDS + 1;
    return 1 + Math.min(BANDS - 1, Math.floor(y / BAND_DEPTH));
  };

/** Every weather off. */
export const noLevels = (): WeatherLevels =>
  Object.fromEntries(WEATHER_TYPES.map((type) => [type, 0])) as WeatherLevels;

/**
 * How far to step a frame on, in milliseconds: never backwards, as the first frame's time can come before the loop
 * started, and never over 100 ms, so a tab coming back from the background doesn't jump.
 */
export const frameStep = (now: number, last: number): number => Math.max(0, Math.min(100, now - last));

/** Moves each level towards what the weather asks for, taking `fadeMs` to go from off to full; off by default. */
export const easeLevels = (levels: WeatherLevels, weather: ShownWeather, ms: number): void => {
  for (const type of WEATHER_TYPES) {
    const target = weather.get(type);
    const goal = target?.intensity ?? 0;
    const fadeMs = target?.fadeMs ?? DEFAULT_WEATHER_FADE_MS;
    const most = fadeMs > 0 ? ms / fadeMs : Infinity;
    levels[type] += Math.max(-most, Math.min(most, goal - levels[type]));
  }
};

/** The fields each particle weather falls in: its own extent in 2.5D, the scene in 2D. */
export const fieldsFor = (
  weather: ShownWeather,
  { floor, size, walls }: { floor: FloorView | undefined; size: MaskSize; walls: SceneWalls },
): Record<ParticleWeather, WeatherView> => {
  const fieldOf = (type: ParticleWeather): WeatherView => {
    const extent = weather.get(type)?.extent ?? (type === "smoke" ? SMOKE_EXTENT : undefined);
    return floor ? view25D(floor, size, weatherArea(extent, walls)) : view2D(size);
  };
  return { rain: fieldOf("rain"), snow: fieldOf("snow"), sparks: fieldOf("sparks"), smoke: fieldOf("smoke") };
};

/** Smoke's reach when its weather gives none: the floor itself, as from a smoke machine, out to the screen's bottom. */
const SMOKE_EXTENT = { left: 0, right: 0, rear: 0 };

/** Whether any weather is asked for. */
export const anyWeather = (weather: ShownWeather): boolean =>
  [...weather.values()].some(({ intensity }) => intensity > 0);

/** Person-scale sizes in floor units for the chosen camera's floor, measured on the calibration page. */
export const useFloorScale = (): FloorScale => {
  const { defaultFloor } = useAppConfig();
  return useMemo(() => floorScale(chosenFloorSize(defaultFloor)), [defaultFloor]);
};
