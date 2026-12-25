import type { GameActionBase } from "./GameSceneData";

/**
 * A clue scroll: a short version of a clue a character gave, shown at the top of the game over the scene. One shows at
 * a time; another replaces it. It goes as its scene ends, or a caricature starts speaking. See docs/game-data.md.
 */
export interface GameClueData {
  /** A short name for the clue, which the HUD lists it by. A clue shown again under the same name replaces it there. */
  name: string;
  /** What the scroll says: room for two short lines, the second after a `\n`. */
  text: string;
  /** The resource name of a sound to play as it appears. */
  sound?: string;
  /** Milliseconds until it goes by itself. By default it stays until it is dismissed or replaced, or its scene ends. */
  timeoutMs?: number;
}

/** Shows a clue scroll, in place of any already showing. Ends at once. */
export interface GameClueAction extends GameActionBase {
  /** The clue. */
  clue: GameClueData;
}

/** Dismisses the clue scroll showing, if any. Ends at once. */
export interface GameDismissClueAction extends GameActionBase {
  /** Always true. */
  dismissClue: true;
}
