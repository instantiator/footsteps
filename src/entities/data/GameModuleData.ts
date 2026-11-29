import type { GameSceneMode } from "./scenes/GameSceneData";
import type { GameSceneAvatarData } from "./scenes/GameAvatarData";
import type { GameSpectatorsData } from "./scenes/GameSpectatorsData";
import type { GameTransitionData } from "./scenes/GameTransitionData";

/** Game-wide settings, which any scene can override. */
export interface GameModulesData {
  /** How scenes are laid out, unless a scene says otherwise. Defaults to `2D`. */
  scene?: GameSceneMode;
  /** What stands in for the player, unless a scene says otherwise. Defaults to `mouse`. */
  avatar?: GameSceneAvatarData;
  /** How spectators, people standing off a 2.5D scene's floor, are shown, unless a scene says otherwise. */
  spectators?: GameSpectatorsData;
  /** How the game moves from one scene to another, unless a stage or scene says otherwise. Defaults to a white fade. */
  transition?: GameTransitionData;
}
