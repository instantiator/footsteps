/** How one scene gives way to the next. */
export type GameTransitionType = "fade" | "fade-direct" | "slide" | "static" | "static-direct";

/**
 * How the game moves to a scene: set on the game's `modules`, a stage, or a scene (a reset scene's over its parent's).
 * The scene being moved to decides; each key left out comes from the broader setting. See docs/videos.md.
 */
export interface GameTransitionData {
  /**
   * `fade` (the default): fades to `colour`, then to the new scene. `fade-direct`: fades straight from one scene to
   * the other. `slide`: the new scene slides in, pushing the old one out. `static`: blocks of static in `colour` take
   * over, then clear to the new scene. `static-direct`: the old scene breaks up into static, showing the new one.
   */
  type?: GameTransitionType;
  /** The colour `fade` and `static` go through: any CSS colour. Defaults to white. */
  colour?: string;
  /** The way `slide` moves: the new scene comes in from the other side. Defaults to `left`. */
  direction?: "left" | "right" | "up" | "down";
  /** Whether the players go with the old scene and come with the new; false keeps them in view. Defaults to true. */
  includePlayers?: boolean;
  /**
   * How long the whole transition takes, in milliseconds. Defaults to 2000.
   *
   * @minimum 0
   */
  durationMs?: number;
}
