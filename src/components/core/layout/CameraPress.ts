import { maskRectForElement, screenPointForMaskPoint } from "../../camera/FloorGeometry";
import type { MonitorTarget, PlayerFrame } from "../../camera/PlayerMonitor";

/** Marks a button a camera player presses by holding a hand over it, eg. a dialog's page arrows. */
export const CAMERA_PRESS_SELECTOR = "[data-camera-press]";

/** How long a hand must stay over a button to press it, unless `data-camera-press` gives milliseconds. */
export const DEFAULT_PRESS_MS = 1000;

/** The class a button has while a hand is over it, which fills a ring round it over the hold. */
export const PRESSING_CLASS = "camera-pressing";

/** The key prefixes for a button's two targets: a hand arriving over it, and a hand held there long enough. */
const OVER = "press-over#";
const HELD = "press-held#";

/** How long a button's hold is, from its attribute. */
const holdOf = (element: Element): number => {
  const ms = Number(element.getAttribute("data-camera-press"));
  return Number.isFinite(ms) && ms > 0 ? ms : DEFAULT_PRESS_MS;
};

/** The buttons' targets for the monitors, and the button behind each key. */
interface PressTargets {
  /** What the monitors check, by key. */
  targets: Record<string, MonitorTarget>;
  /** The button behind each key. */
  elements: Map<string, Element>;
}

/**
 * The buttons a camera player can press in the viewport, as two targets each: one entered as soon as a hand is over
 * it, to start the ring, and one entered once the hand has stayed for the hold, to press it.
 * @param key a key for the button that stays the same while it does
 */
export const pressTargets = (
  canvas: HTMLCanvasElement,
  mask: PlayerFrame,
  {
    mirrored,
    key,
    isTopmostAt,
  }: {
    mirrored: boolean;
    key: (element: Element) => string;
    isTopmostAt: (element: Element) => MonitorTarget["isTopmostAt"];
  },
): PressTargets => {
  const canvasRect = canvas.getBoundingClientRect();
  const targets: Record<string, MonitorTarget> = {};
  const elements = new Map<string, Element>();
  for (const element of canvas.closest(".gameViewport")?.querySelectorAll(CAMERA_PRESS_SELECTOR) ?? []) {
    const rect = maskRectForElement(element.getBoundingClientRect(), canvasRect, mask, mirrored);
    const shared = { rect, threshold: 0.5, isTopmostAt: isTopmostAt(element) };
    for (const [prefix, holdMs] of [
      [OVER, 0],
      [HELD, holdOf(element)],
    ] as const) {
      targets[prefix + key(element)] = { ...shared, interactions: ["hand-enter", "hand-exit"], holdMs };
      elements.set(prefix + key(element), element);
    }
  }
  return { targets, elements };
};

/**
 * Acts on a hand's interaction with a button: arriving starts its ring, leaving stops it, and a hold presses it.
 * @returns whether the key was a button's
 */
export const pressButton = (key: string, interaction: string, element: Element | undefined): boolean => {
  if (!key.startsWith(OVER) && !key.startsWith(HELD)) return false;
  if (!(element instanceof HTMLElement)) return true;
  if (key.startsWith(OVER)) {
    element.style.setProperty("--camera-press-ms", `${holdOf(element)}ms`);
    element.classList.toggle(PRESSING_CLASS, interaction === "hand-enter");
  } else if (interaction === "hand-enter") {
    element.classList.remove(PRESSING_CLASS);
    element.click();
  }
  return true;
};

/**
 * Marks each tracked hand with a small circle while there is a button to press, so camera players can see where their
 * hands are over a dialog; and hides them otherwise.
 * @param layer the element the circles go in, laid over the viewport
 */
export const drawHandMarkers = (
  layer: HTMLElement,
  canvas: HTMLCanvasElement,
  players: PlayerFrame[],
  mirrored: boolean,
): void => {
  const pressable = canvas.closest(".gameViewport")?.querySelector(CAMERA_PRESS_SELECTOR) !== null;
  const canvasRect = canvas.getBoundingClientRect();
  const layerRect = layer.getBoundingClientRect();
  const hands = pressable
    ? players.flatMap((player) =>
        [player.keyPoints.leftHand, player.keyPoints.rightHand].flatMap((hand) =>
          hand ? [screenPointForMaskPoint(hand, canvasRect, player, mirrored)] : [],
        ),
      )
    : [];
  while (layer.childElementCount < hands.length)
    layer.append(Object.assign(document.createElement("div"), { className: "camera-hand-marker" }));
  [...layer.children].forEach((marker, i) => {
    if (!(marker instanceof HTMLElement)) return;
    const hand = hands.at(i);
    marker.hidden = hand === undefined;
    if (hand) marker.style.translate = `${hand.x - layerRect.left}px ${hand.y - layerRect.top}px`;
  });
};
