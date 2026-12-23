/**
 * Where each engine layer paints in the game viewport, back to front: one place each. The three author layers hold
 * the scenes' templates; the rest are the engine's own. Battery and wake-lock notices sit outside the viewport, fixed
 * over the whole page (z-index 1000), so they show whatever the game is doing.
 */
export const LAYER_ORDER = {
  /** `backgroundTemplate`: backdrops and the floor. */
  background: 1,
  /** `interactionTemplate`: what stands on the floor, sorted by depth among the players. */
  interaction: 2,
  /** Weather over the whole scene, players included, which never hides the overlay. */
  sceneWeather: 3,
  /** `overlayTemplate`: HUD-like content, dialogs and scrolls. */
  overlay: 4,
  /** QR code outlines, hidden while a dialog or scroll shows. */
  qr: 5,
  /** The camera preview, never covered by the scene. */
  preview: 6,
  /** The circles on camera players' hands. */
  handMarkers: 7,
  /** A transition's cover, which hides everything beneath it, players and dialogs included. */
  covers: 8,
  /** The debug overlay. */
  debug: 9,
  /** The loading bar. */
  loading: 10,
  /** The game's HUD, and the panel to type QR codes in. */
  hud: 11,
} as const;

/** The order as CSS custom properties, eg. `--layer-hand-markers`, for the stylesheets' layers to take. */
export const LAYER_ORDER_PROPERTIES: Record<string, string> = Object.fromEntries(
  Object.entries(LAYER_ORDER).map(([layer, z]) => [
    `--layer-${layer.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`,
    String(z),
  ]),
);
