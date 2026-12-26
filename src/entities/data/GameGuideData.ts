/** Who a guide step is for, or about: what an NPC says, or what the players, the operator or the host do. */
export type GameGuideStepType = "npc-speech" | "player-activity" | "operator-activity" | "host-activity";

/**
 * One step of a stage or challenge, in the game guide the operator and host follow.
 * Descriptions are plain text: lines starting `- ` show as bullets, and a blank line starts a new paragraph.
 */
export interface GameGuideStep {
  /** Whose step this is, which sets its colour in the guide. */
  type: GameGuideStepType;
  /** The step's heading, eg. "Reindeericorn: reindeer-1" for a speech, or "Mazes" for an activity. */
  title: string;
  /** What is said or done, eg. a speech's full text, or an activity's steps as bullets. Optional. */
  description?: string;
  /** Resource names (keys of `resources`) of pictures for the step, eg. a puzzle's solutions. Optional. */
  images?: string[];
  /** For a puzzle or a search: how the guide's overview lists it, in its stage's block. Optional. */
  overview?: GameGuideOverviewEntry;
}

/** A puzzle or a search, as the guide's overview lists it. */
export interface GameGuideOverviewEntry {
  /** A very short name, eg. "Mazes". */
  name: string;
  /** The rooms or places it happens in, eg. ["kitchen", "fridge"]. */
  rooms: string[];
}

/** What the game guide shows for a stage or a challenge, besides its label and its automatic completion step. */
export interface GameGuideData {
  /** A short summary of what happens, as plain text (see {@link GameGuideStep}). Optional. */
  description?: string;
  /** Resource name (a key of `resources`) of a picture of the most representative scene. Optional. */
  image?: string;
  /** The steps, in order. A challenge's notes and its completion step are added after them. Optional. */
  steps?: GameGuideStep[];
  /** For a stage: the characters met in it, for the guide's overview, eg. ["Crumbles", "Reindeer-icorns"]. Optional. */
  characters?: string[];
}

/** One thing to set up before the game, in the setup guide: eg. hide a box, or lock a key in it. */
export interface GameSetupStep {
  /** Where it's done, eg. "Kitchen". All the steps in the same place are grouped under it. */
  location: string;
  /** The box, bag or hiding place the step fills, shown in bold before the title, eg. "Key box". Optional. */
  container?: string;
  /** The step's heading, eg. "contains the tree box key", or "Set up the tech" without a container. */
  title: string;
  /** What to do, as plain text (see {@link GameGuideStep}). Optional. */
  description?: string;
  /** Resource names (keys of `resources`) of pictures for the step. Optional. */
  images?: string[];
}
