import {
  WEATHER_TYPES,
  type GameWeatherData,
  type GameWeatherExtentData,
  type GameWeatherType,
} from "../entities/data/scenes/GameWeatherData";

/** The keywords each side of a weather extent allows, besides a number of floor units. */
export const EXTENT_KEYWORDS = {
  /** The left edge's keywords. */
  left: ["fill", "left-wall"],
  /** The right edge's keywords. */
  right: ["fill", "right-wall"],
  /** The rear edge's keywords. */
  rear: ["horizon", "rear-wall"],
  /** The front edge's keywords. */
  front: ["fill"],
} as const;

/** A side of a weather extent. */
export type ExtentSide = keyof typeof EXTENT_KEYWORDS;

/** The picker's choice for one side: "default" (left out), "number", or one of the side's keywords. */
export interface SideChoice {
  /** What was chosen. */
  choice: string;
  /** The number of floor units, used when the choice is "number". */
  value: number;
}

/** The picker's choice for every side. */
export type ExtentChoices = Record<ExtentSide, SideChoice>;

/** Whether a kind of weather is picked, and how strong. */
export interface WeatherPick {
  /** Whether the kind is in the scene. */
  on: boolean;
  /** How strong it is, from 0 to 1. */
  intensity: number;
}

/** Each kind of weather's pick. */
export type WeatherPicks = Record<GameWeatherType, WeatherPick>;

/** Every kind unpicked, at half strength. */
export const noPicks = (): WeatherPicks => {
  const unpicked = (): WeatherPick => ({ on: false, intensity: 0.5 });
  return {
    dark: unpicked(),
    rain: unpicked(),
    snow: unpicked(),
    fog: unpicked(),
    smoke: unpicked(),
    stormy: unpicked(),
    sparks: unpicked(),
  };
};

/** Every side at its default. */
export const defaultExtents = (): ExtentChoices => ({
  left: { choice: "default", value: 0 },
  right: { choice: "default", value: 0 },
  rear: { choice: "default", value: 0 },
  front: { choice: "default", value: 0 },
});

/** One side's extent: a number, one of its keywords, or undefined for the default. */
const sideExtent = <K extends string>({ choice, value }: SideChoice, keywords: readonly K[]) =>
  choice === "number" ? value : keywords.find((keyword) => keyword === choice);

/** The extent chosen, or undefined when every side is at its default. */
const extentOf = (choices: ExtentChoices): GameWeatherExtentData | undefined => {
  const extent: GameWeatherExtentData = {
    left: sideExtent(choices.left, EXTENT_KEYWORDS.left),
    right: sideExtent(choices.right, EXTENT_KEYWORDS.right),
    rear: sideExtent(choices.rear, EXTENT_KEYWORDS.rear),
    front: sideExtent(choices.front, EXTENT_KEYWORDS.front),
  };
  return Object.values(extent).some((side) => side !== undefined) ? extent : undefined;
};

/** The weather picked, as a scene's `weather`; the extent is shared by every kind, and left out at its default. */
export const weatherFromPicks = (picks: WeatherPicks, choices: ExtentChoices): GameWeatherData[] => {
  const extent = extentOf(choices);
  return WEATHER_TYPES.filter((type) => picks[type].on).map((type) => ({
    type,
    intensity: picks[type].intensity,
    ...(extent && { extent }),
  }));
};
