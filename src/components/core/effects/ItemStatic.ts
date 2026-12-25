import type { GameStaticOptions, GameEffectDuration } from "../../../entities/data/scenes/GameEffectData";
import { staticPixels } from "../../camera/DrawPeople";
import { PlayerStatic, type StaticSettings } from "../../camera/PlayerStatic";
import { easingFunction } from "./EasingProbe";
import { sceneRect } from "./EffectTargets";

/** How often an item's static changes pattern: about as often as a player's camera frames. */
const FRAME_MS = 1000 / 15;

/** Pixels per block in the mask image, so the blocks stay sharp as it scales to the element. */
const MASK_SCALE = 4;

/** What a static effect, on players or items, is set to do: its keys with their defaults. */
export const staticSettings = (
  {
    pixelSize = 0.5,
    proportion = 0.5,
    easeMs = 500,
    easeOutMs,
    durationMs = "indefinite",
    easing = "linear",
  }: GameStaticOptions & { durationMs?: number | GameEffectDuration; easing?: string },
  still: boolean,
): StaticSettings => ({
  pixelSize,
  proportion,
  easeMs,
  easeOutMs: easeOutMs ?? easeMs,
  durationMs: typeof durationMs === "number" ? durationMs : undefined,
  easing: easing === "linear" ? (progress: number) => progress : easingFunction(easing),
  still,
});

/** A running item static, shaped as the animations item effects track. */
export interface ItemStaticRun {
  /** Called once it ends by itself; cleared to stop that. */
  onfinish: (() => void) | null;
  /** Removes it at once. */
  cancel: () => void;
  /** Ends it at once, as if it had run out. */
  finish: () => void;
  /** Nothing to keep: it never lets go by itself. */
  persist: () => void;
}

/** The mask showing what static leaves of an element: kept blocks opaque, erased ones clear. */
const maskImage = (
  canvas: HTMLCanvasElement,
  { columns, rows }: { columns: number; rows: number },
  proportion: number,
  seed: number,
): string => {
  const context = canvas.getContext("2d");
  if (!context) return proportion >= 0.5 ? "linear-gradient(transparent, transparent)" : "none";
  const erased = staticPixels(columns, rows, proportion, seed);
  context.clearRect(0, 0, canvas.width, canvas.height);
  for (let block = 0; block < columns * rows; block++) {
    if (erased[block * 4 + 3] > 0) continue;
    context.fillRect((block % columns) * MASK_SCALE, Math.floor(block / columns) * MASK_SCALE, MASK_SCALE, MASK_SCALE);
  }
  return `url(${canvas.toDataURL()})`;
};

/**
 * Covers an element in static, by masking away its blocks, until it runs out or is cancelled: then the mask goes,
 * calling `onEnd` only if it ran out. It stops quietly if the element leaves the page.
 */
export const startItemStatic = (
  element: HTMLElement,
  settings: StaticSettings,
  onEnd: (element: HTMLElement) => void,
): ItemStaticRun => {
  const startedAt = performance.now();
  const look = new PlayerStatic(settings, startedAt);
  const { width, height } = element.getBoundingClientRect();
  const block = Math.max((sceneRect(element).width * settings.pixelSize) / 100, 1);
  const columns = Math.max(1, Math.round(width / block));
  const rows = Math.max(1, Math.round(height / block));
  const canvas = document.createElement("canvas");
  canvas.width = columns * MASK_SCALE;
  canvas.height = rows * MASK_SCALE;
  let frame: number | undefined;
  let drawnAt = -Infinity;
  let seed = 0;

  const unmask = () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    element.style.removeProperty("mask-image");
    element.style.removeProperty("mask-size");
    element.style.removeProperty("mask-repeat");
  };
  const run: ItemStaticRun = {
    onfinish: () => onEnd(element),
    cancel: unmask,
    finish: () => {
      unmask();
      run.onfinish?.();
    },
    persist: () => undefined,
  };
  const draw = (now: number) => {
    if (!element.isConnected) return unmask();
    if (settings.durationMs !== undefined && now - startedAt >= settings.durationMs) return run.finish();
    if (now - drawnAt >= FRAME_MS) {
      drawnAt = now;
      const { proportion, still } = look.lookAt(now);
      element.style.setProperty("mask-image", maskImage(canvas, { columns, rows }, proportion, still ? 1 : ++seed));
      element.style.setProperty("mask-size", "100% 100%");
      element.style.setProperty("mask-repeat", "no-repeat");
    }
    frame = requestAnimationFrame(draw);
  };
  draw(startedAt);
  return run;
};
