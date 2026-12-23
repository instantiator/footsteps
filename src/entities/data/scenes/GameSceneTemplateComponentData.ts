import type { GameSceneComponentBase } from "./GameSceneData";

/**
 * Where a template is read from: `local` (path on this site), `relative` (relative to the repository's location),
 * `url` (absolute URL, fetched as-is) or `embedded` (text inline in `content`).
 */
export type TemplateSourceType = "local" | "relative" | "url" | "embedded";

/**
 * A scene's templates, one for each of the layers it can draw into. Each layer spans every scene shown, overview to
 * challenges, so what one scene draws can sit among what another draws.
 */
export interface GameSceneLayerTemplates {
  /**
   * Template for `scene-background`: what never comes in front of anything, such as the backdrop, the floor and its
   * areas. Not sorted by depth; its surfaces paint back to front by class.
   */
  backgroundTemplate?: GameSceneTemplateSourceData;
  /**
   * Template for `scene-interaction`: what stands among the players, such as floor items, walls and the screen
   * foreground, sorted by depth in a 2.5D scene.
   */
  interactionTemplate?: GameSceneTemplateSourceData;
  /** Template for `scene-overlay`: 2D content in front of every player and all weather, such as scores and hints. */
  overlayTemplate?: GameSceneTemplateSourceData;
}

/** A scene built from Handlebars templates, one for each layer. */
export interface GameSceneTemplateComponentData extends GameSceneComponentBase, GameSceneLayerTemplates {
  type: "template";
}

/** Says where to find a template's text. */
export interface GameSceneTemplateSourceData {
  /** How `templateSource` is resolved, or `embedded` to use `content`. */
  sourceType: TemplateSourceType;
  /** Path or URL of the template, interpreted according to `sourceType`. Unused for `embedded`. */
  templateSource?: string;
  /** The template text itself. Used only when `sourceType` is `embedded`. */
  content?: string;
}
