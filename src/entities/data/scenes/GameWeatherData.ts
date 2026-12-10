import type { GameActionBase, GameExpressionSource } from "./GameSceneData";

/** The kinds of weather. `fog` is fog of war; `stormy` is lightning, which briefly cancels `dark`. */
export const WEATHER_TYPES = ["dark", "rain", "snow", "fog", "smoke", "stormy", "sparks"] as const;

/** A kind of weather. */
export type GameWeatherType = (typeof WEATHER_TYPES)[number];

/** Where in a 2.5D scene's floor weather reaches; a missing side reaches the first wall, else the screen edge or horizon. */
export interface GameWeatherExtentData {
  /** The left edge: a number of floor units, to the screen edge, or to the left wall. */
  left?: number | "fill" | "left-wall";
  /** The right edge: a number of floor units, to the screen edge, or to the right wall. */
  right?: number | "fill" | "right-wall";
  /** The rear edge: a number of floor units, to the horizon, or to the rear wall. */
  rear?: number | "horizon" | "rear-wall";
  /** The front edge: a number of floor units, or to the bottom of the screen. */
  front?: number | "fill";
}

/** One kind of weather in a scene. Scenes ignore extents in 2D, where weather covers the scene. */
export interface GameWeatherData {
  /** The kind of weather. A scene has one of each kind at a time. */
  type: GameWeatherType;
  /** How strong it is, from 0 to 1 (0 is off), or an expression for that, as `startWeather` works it out. */
  intensity: number | GameExpressionSource;
  /** Where on the floor it reaches. */
  extent?: GameWeatherExtentData;
  /**
   * Milliseconds to ease to this intensity. Defaults to 2000.
   *
   * @minimum 0
   */
  fadeMs?: number;
}

/** Weather as it is on screen: its intensity worked out to a number from 0 to 1. */
export interface ResolvedWeather {
  /** How strong it is, from 0 (off) to 1. */
  intensity: number;
  /** Where on the floor it reaches. */
  extent?: GameWeatherExtentData;
  /** Milliseconds to ease to this intensity. */
  fadeMs: number;
}

/** Starts weather in this scene, or changes the weather of that type already there, until the scene next starts. */
export interface GameStartWeatherAction extends GameActionBase {
  /** The weather to start. */
  startWeather: GameWeatherData;
}

/** Stops one kind of weather, until the scene next starts. */
export interface GameStopWeatherAction extends GameActionBase {
  /** The kind to stop, or the kind and how long it takes to fade away. */
  stopWeather:
    | GameWeatherType
    | {
        /** The kind to stop. */
        type: GameWeatherType;
        /**
         * Milliseconds to fade away. Defaults to 2000.
         *
         * @minimum 0
         */
        fadeMs?: number;
      };
}

/** Stops all weather, including what the scene declares, until the scene next starts. */
export interface GameClearWeatherAction extends GameActionBase {
  /** True, or an object saying how long it takes to fade away. */
  clearWeather:
    | true
    | {
        /**
         * Milliseconds to fade away. Defaults to 2000.
         *
         * @minimum 0
         */
        fadeMs?: number;
      };
}
