import {
  WEATHER_TYPES,
  type GameWeatherData,
  type GameWeatherExtentData,
} from "../../../entities/data/scenes/GameWeatherData";
import type { GameAction } from "../../../entities/data/scenes/GameSceneData";
import { isDefined } from "../../../util/ObjectUtils";

/** The keywords each side of an extent may be, besides a number. */
const EXTENT_KEYWORDS: Record<keyof GameWeatherExtentData, readonly string[]> = {
  left: ["fill", "left-wall"],
  right: ["fill", "right-wall"],
  rear: ["horizon", "rear-wall"],
  front: ["fill"],
};

/** Whether a name is a kind of weather. */
const isWeatherType = (name: unknown): boolean => WEATHER_TYPES.some((type) => type === name);

/** Why weather's extent is wrong, or undefined if it isn't. */
const extentProblem = (extent: GameWeatherExtentData): string | undefined => {
  for (const side of ["left", "right", "rear", "front"] as const) {
    const [keywords, value] = [EXTENT_KEYWORDS[side], extent[side]];
    if (value !== undefined && typeof value !== "number" && !keywords.includes(value)) {
      return `extent.${side} must be a number or one of ${keywords.join(", ")}, not "${value}"`;
    }
  }
  return undefined;
};

/** Why a weather type is wrong, or undefined if it isn't. */
const typeProblem = (type: unknown): string | undefined =>
  isWeatherType(type) ? undefined : `there is no weather "${String(type)}"; use ${WEATHER_TYPES.join(", ")}`;

/** Why a time to fade is wrong, or undefined if it isn't. */
const fadeProblem = (fadeMs: number | undefined): string | undefined =>
  (fadeMs ?? 0) < 0 ? "a duration can't be negative" : undefined;

/** Why an intensity is wrong, or undefined if it isn't: a number must be 0-1, and a scene's must be a number. */
const intensityProblem = (intensity: number | string, declaredInScene: boolean): string | undefined => {
  if (typeof intensity === "number")
    return intensity < 0 || intensity > 1 ? "intensity must be between 0 and 1" : undefined;
  return declaredInScene
    ? "a scene's weather needs a number for its intensity; use a startWeather action for an expression"
    : undefined;
};

/** Why weather can't be used, or undefined if it can. */
const weatherProblem = ({ type, intensity, extent, fadeMs }: GameWeatherData, declaredInScene: boolean) =>
  typeProblem(type) ??
  intensityProblem(intensity, declaredInScene) ??
  (isDefined(extent) ? extentProblem(extent) : undefined) ??
  fadeProblem(fadeMs);

/** Why a weather action can't be used, or undefined if it can, or isn't one. */
export const weatherActionProblem = (action: GameAction): string | undefined => {
  if ("startWeather" in action) return weatherProblem(action.startWeather, false);
  if ("stopWeather" in action) {
    const { stopWeather } = action;
    return typeof stopWeather === "string"
      ? typeProblem(stopWeather)
      : (typeProblem(stopWeather.type) ?? fadeProblem(stopWeather.fadeMs));
  }
  if ("clearWeather" in action)
    return action.clearWeather === true ? undefined : fadeProblem(action.clearWeather.fadeMs);
  return undefined;
};

/**
 * Checks the weather a scene declares: each entry, and that no type is declared twice.
 * @throws naming `path` and the entry
 */
export const checkSceneWeather = (weather: GameWeatherData[] | undefined, path: string): void => {
  const seen = new Set<string>();
  (weather ?? []).forEach((entry, w) => {
    const problem =
      weatherProblem(entry, true) ?? (seen.has(entry.type) ? `"${entry.type}" is declared twice` : undefined);
    if (isDefined(problem)) throw new Error(`${path} › weather[${w}]: ${problem}`);
    seen.add(entry.type);
  });
};
