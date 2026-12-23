import type { GameTransitionData, GameTransitionType } from "../../../entities/data/scenes/GameTransitionData";
import { staticGrid, staticPixels } from "../../camera/DrawPeople";
import { INTERACTION_LAYER_CLASS } from "../../camera/PlayerPosition";
import { LAYER_ORDER } from "./LayerOrder";

/** A transition with every setting filled in. */
export type ResolvedTransition = Required<GameTransitionData>;

/** Today's look: a two-second fade through white, players included. */
export const DEFAULT_TRANSITION: ResolvedTransition = {
  type: "fade",
  colour: "white",
  direction: "left",
  includePlayers: true,
  durationMs: 2000,
};

/** The shortest a transition through a colour may take in safe mode: each half at least a third of a second. */
const SAFE_TRANSITION_MS = 700;

/** What each flickering transition is swapped for in safe mode. */
const SAFE_TYPES: Partial<Record<GameTransitionType, GameTransitionType>> = {
  static: "fade",
  "static-direct": "fade-direct",
};

/**
 * A transition made gentle for safe mode: static flickers every frame, so it becomes the matching fade, and a fade
 * through a colour is slowed so it never flashes more than 3 times a second.
 */
export const safeTransition = (transition: ResolvedTransition): ResolvedTransition => ({
  ...transition,
  type: SAFE_TYPES[transition.type] ?? transition.type,
  durationMs: Math.max(transition.durationMs, SAFE_TRANSITION_MS),
});

/** The players' layers: kept out of a transition that leaves them alone. */
const PLAYER_LAYERS = ".characterCanvasStack, .mouse-feet-avatar";

/** Marks the viewport while players stay above a transition, so CSS can lift them over its cover. */
export const PLAYERS_OVER_ATTRIBUTE = "data-players-over";

/** How big a block of transition static is, as a % of the scene's width. */
const STATIC_BLOCK_PERCENT = 2.5;

/** How many pixels a mask draws each block of static with, so a scaled mask stays blocky. */
const MASK_BLOCK_PX = 8;

/** Animates an element, resolving when it is done; at once where the browser can't animate (as in tests). */
const animate = (element: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions): Promise<unknown> =>
  typeof element.animate === "function" ? element.animate(keyframes, options).finished : Promise.resolve();

/** Resolves on the next frame, once React has had a chance to commit. */
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** Calls `draw` each frame with how far through `durationMs` it is (0 to 1), resolving after the last. */
const eachFrameFor = (durationMs: number, draw: (progress: number) => void): Promise<void> =>
  new Promise((resolve) => {
    const start = performance.now();
    const step = () => {
      const progress = durationMs <= 0 ? 1 : Math.min(1, (performance.now() - start) / durationMs);
      draw(progress);
      if (progress < 1) requestAnimationFrame(step);
      else resolve();
    };
    step();
  });

/** A layer laid over the whole scene, where its host puts it. */
const coverLayer = <K extends "div" | "canvas">(tag: K, zIndex: number): HTMLElementTagNameMap[K] => {
  const element = document.createElement(tag);
  element.className = "sceneTransitionCover";
  Object.assign(element.style, {
    position: "absolute",
    inset: "0",
    width: "100%",
    height: "100%",
    zIndex,
    pointerEvents: "none",
  });
  element.setAttribute("aria-hidden", "true");
  return element;
};

/** Paints blocks of static in a colour onto a small canvas: each block shows with the given chance. */
const paintStatic = (canvas: HTMLCanvasElement, colour: string, proportion: number, blockPx = 1): void => {
  const context = canvas.getContext("2d");
  if (!context) return;
  const columns = canvas.width / blockPx;
  const rows = canvas.height / blockPx;
  const pixels = staticPixels(columns, rows, proportion, Math.random() * 1e9);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = colour;
  for (let index = 0; index < columns * rows; index++) {
    if (pixels[index * 4 + 3] > 0)
      context.fillRect((index % columns) * blockPx, Math.floor(index / columns) * blockPx, blockPx, blockPx);
  }
};

/** Sizes a canvas to hold the scene's blocks of static, at the given pixels a block. */
const staticCanvas = (
  viewport: HTMLElement,
  blockPx: number,
  canvas = document.createElement("canvas"),
): HTMLCanvasElement => {
  const { columns, rows } = staticGrid(viewport.clientWidth || 16, viewport.clientHeight || 9, STATIC_BLOCK_PERCENT);
  canvas.width = columns * blockPx;
  canvas.height = rows * blockPx;
  return canvas;
};

/**
 * A frozen copy of the scene on screen, to animate as the old scene while the live one shows the new: ids and scene
 * scopes stripped (so nothing finds it), canvases copied, videos drawn as their current frame, players left out unless
 * included, and inert.
 */
export const snapshotScene = (scene: HTMLElement, includePlayers: boolean): HTMLElement => {
  const copy = scene.cloneNode(true);
  if (!(copy instanceof HTMLElement)) throw new Error("a scene copies as an element");
  const sources = [...scene.querySelectorAll<HTMLCanvasElement | HTMLVideoElement>("canvas, video")];
  [...copy.querySelectorAll<HTMLCanvasElement | HTMLVideoElement>("canvas, video")].forEach((element, index) => {
    const source = sources[index];
    const canvas = element instanceof HTMLCanvasElement ? element : document.createElement("canvas");
    if (source instanceof HTMLVideoElement) {
      canvas.width = source.videoWidth || source.clientWidth;
      canvas.height = source.videoHeight || source.clientHeight;
      canvas.className = element.className;
      canvas.style.cssText = element.style.cssText;
      element.replaceWith(canvas);
    }
    if (canvas.width > 0 && canvas.height > 0)
      canvas.getContext("2d")?.drawImage(source, 0, 0, canvas.width, canvas.height);
  });
  if (!includePlayers) copy.querySelectorAll(PLAYER_LAYERS).forEach((layer) => layer.remove());
  [copy, ...copy.querySelectorAll("[id], [data-scene-scope]")].forEach((element) => {
    element.removeAttribute("id");
    element.removeAttribute("data-scene-scope");
  });
  copy.classList.add("sceneTransitionCover");
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  Object.assign(copy.style, { opacity: "1", zIndex: String(LAYER_ORDER.covers), pointerEvents: "none" });
  return copy;
};

/** The parts of the live scene a transition moves: all of it, or all but the players. */
export const sceneryOf = (scene: HTMLElement, includePlayers: boolean): HTMLElement[] => {
  if (includePlayers) return [scene];
  const depthStack = scene.querySelector<HTMLElement>(`:scope > .${INTERACTION_LAYER_CLASS}`);
  return [...scene.children, ...(depthStack?.children ?? [])].filter(
    (part): part is HTMLElement =>
      part instanceof HTMLElement &&
      part !== depthStack &&
      !part.matches(PLAYER_LAYERS) &&
      !part.classList.contains("sceneTransitionCover"),
  );
};

/** Where a slide starts the new scene from, as a translate: the side opposite the way it moves. */
const slideFrom = (direction: ResolvedTransition["direction"]): string =>
  ({ left: "100% 0", right: "-100% 0", up: "0 100%", down: "0 -100%" })[direction];

/** Where a slide sends the old scene. */
const slideTo = (direction: ResolvedTransition["direction"]): string =>
  ({ left: "-100% 0", right: "100% 0", up: "0 -100%", down: "0 100%" })[direction];

/** What a transition works on: the viewport, its live scene, where covers go, and how to show the new scene. */
interface TransitionStage {
  viewport: HTMLElement;
  scene: HTMLElement;
  host: HTMLElement;
  swap: () => Promise<void>;
}

/** Fades or breaks up to a colour over the old scene, swaps, then clears to the new. */
const throughColour = async ({ viewport, host, swap }: TransitionStage, transition: ResolvedTransition) => {
  const half = transition.durationMs / 2;
  const zIndex = host === viewport ? LAYER_ORDER.covers : 1;
  if (transition.type === "fade") {
    const cover = coverLayer("div", zIndex);
    cover.style.background = transition.colour;
    host.append(cover);
    await animate(cover, [{ opacity: 0 }, { opacity: 1 }], { duration: half, fill: "forwards" });
    await swap();
    await animate(cover, [{ opacity: 1 }, { opacity: 0 }], { duration: half, fill: "forwards" });
    return cover.remove();
  }
  const cover = staticCanvas(viewport, 1, coverLayer("canvas", zIndex));
  cover.style.imageRendering = "pixelated";
  host.append(cover);
  await eachFrameFor(half, (progress) => paintStatic(cover, transition.colour, progress));
  await swap();
  await eachFrameFor(half, (progress) => paintStatic(cover, transition.colour, 1 - progress));
  cover.remove();
};

/** Swaps at once under a copy of the old scene, then fades, slides or breaks up the copy to show the new scene. */
const direct = async ({ viewport, scene, host, swap }: TransitionStage, transition: ResolvedTransition) => {
  const { type, durationMs: duration, includePlayers, direction } = transition;
  const copy = snapshotScene(scene, includePlayers);
  if (host !== viewport) copy.style.zIndex = "1";
  host.append(copy);
  await swap();
  if (type === "fade-direct") await animate(copy, [{ opacity: 1 }, { opacity: 0 }], { duration, fill: "forwards" });
  if (type === "slide") {
    const moving = sceneryOf(scene, includePlayers).map((part) =>
      animate(part, [{ translate: slideFrom(direction) }, { translate: "0 0" }], { duration, easing: "ease-in-out" }),
    );
    const leaving = [{ translate: "0 0" }, { translate: slideTo(direction) }];
    moving.push(animate(copy, leaving, { duration, easing: "ease-in-out", fill: "forwards" }));
    await Promise.all(moving);
  }
  if (type === "static-direct") {
    const mask = staticCanvas(viewport, MASK_BLOCK_PX);
    Object.assign(copy.style, { maskSize: "100% 100%", webkitMaskSize: "100% 100%" });
    await eachFrameFor(duration, (progress) => {
      paintStatic(mask, "black", 1 - progress, MASK_BLOCK_PX);
      const image = `url(${mask.toDataURL()})`;
      Object.assign(copy.style, { maskImage: image, webkitMaskImage: image });
    });
  }
  copy.remove();
};

/**
 * Plays a transition from the scene on screen to the next, calling `swap` to show the next at the right moment.
 * Players left out of it are lifted over its cover, which then goes in the depth stack under them. Without a viewport
 * (as in tests), it only waits as long as the transition would take.
 */
export async function playTransition(
  viewport: HTMLElement | null,
  transition: ResolvedTransition,
  show: () => void,
): Promise<void> {
  const swap = async () => {
    show();
    await nextFrame();
  };
  const scene = viewport?.querySelector<HTMLElement>(":scope > .gameScene");
  if (!viewport || !scene) {
    await new Promise((resolve) => setTimeout(resolve, transition.durationMs / 2));
    show();
    return new Promise((resolve) => setTimeout(resolve, transition.durationMs / 2));
  }
  const depthStack = scene.querySelector<HTMLElement>(`:scope > .${INTERACTION_LAYER_CLASS}`);
  const host = !transition.includePlayers && depthStack ? depthStack : viewport;
  if (host !== viewport) viewport.setAttribute(PLAYERS_OVER_ATTRIBUTE, "");
  try {
    const stage = { viewport, scene, host, swap };
    if (transition.type === "fade" || transition.type === "static") await throughColour(stage, transition);
    else await direct(stage, transition);
  } finally {
    viewport.removeAttribute(PLAYERS_OVER_ATTRIBUTE);
    viewport.querySelectorAll(".sceneTransitionCover").forEach((cover) => cover.remove());
  }
}
