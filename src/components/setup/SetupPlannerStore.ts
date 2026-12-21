import type { GameSceneMode } from "../../entities/data/scenes/GameSceneData";

/** What the setup planner keeps between visits: the form's numbers, the assumptions, the webcam and the screen view. */
export interface SavedPlanner {
  /** The form's values that were filled in, by field. */
  values: Record<string, number>;
  /** The assumptions changed from their defaults, or all of them, by name. */
  constants: Record<string, number>;
  /** The webcam chosen, as its index in the planner's list. */
  webcam: number;
  /** Which kind of game the screen view shows. */
  view: GameSceneMode;
}

/** The local storage key that holds the planner's {@link SavedPlanner}. */
const PLANNER_KEY = "footsteps:setup-planner";

/** The finite numbers in an object, by key; anything else counts as blank. */
export const numbersIn = (value: unknown): Record<string, number> =>
  typeof value === "object" && value !== null
    ? Object.fromEntries(Object.entries(value).filter(([, entry]) => Number.isFinite(entry)))
    : {};

/** The saved planner, or undefined if there is none, or storage can't be read or holds anything unexpected. */
export const loadPlanner = (): SavedPlanner | undefined => {
  if (typeof window === "undefined") return undefined; // prerendering, with no player's storage
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(PLANNER_KEY) ?? "null");
    if (typeof saved !== "object" || saved === null) return undefined;
    const field = new Map<string, unknown>(Object.entries(saved));
    const webcam = field.get("webcam");
    return {
      values: numbersIn(field.get("values")),
      constants: numbersIn(field.get("constants")),
      webcam: Number.isInteger(webcam) ? Number(webcam) : 0,
      view: field.get("view") === "2.5D" ? "2.5D" : "2D",
    };
  } catch {
    return undefined;
  }
};

/** Saves the planner for later visits; where storage can't be written, it starts afresh next time. */
export const savePlanner = (planner: SavedPlanner): void => {
  try {
    localStorage.setItem(PLANNER_KEY, JSON.stringify(planner));
  } catch (error) {
    console.warn("Could not save the setup planner's values:", error);
  }
};
