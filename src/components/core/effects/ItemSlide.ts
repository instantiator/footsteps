import type { GameFloorPlace } from "../../../entities/data/scenes/GameEffectData";
import { placedFloorX } from "../layout/FloorPlacement";
import { floorValue, type FloorAxis } from "../layout/FloorValues";
import { wallsIn } from "../weather/WeatherExtent";
import { easingFunction } from "./EasingProbe";

/** The floor attribute an item slide moves on each axis. */
const ATTRIBUTES: Record<FloorAxis, string> = { x: "data-floor-x", y: "data-floor-y", z: "data-floor-height" };

/** One axis of a slide: the items with a value on it, where each starts, and how far they all go. */
interface AxisSlide {
  attribute: string;
  items: Element[];
  starts: number[];
  by: number;
}

/** How many slides each element is in, for {@link isSliding}. */
const slides = new Map<Element, number>();

/**
 * Whether an element is sliding, or stopped sliding less than a frame ago, so that whatever else would move it
 * (remain visible) leaves it alone until its slide is done.
 */
export const isSliding = (element: Element): boolean => slides.has(element);

/** Counts an element into a slide, and returns how to count it out a frame after the slide stops. */
const markSliding = (element: Element): (() => void) => {
  slides.set(element, (slides.get(element) ?? 0) + 1);
  let done = false;
  return () => {
    if (done) return;
    done = true;
    requestAnimationFrame(() => {
      const count = (slides.get(element) ?? 1) - 1;
      if (count > 0) slides.set(element, count);
      else slides.delete(element);
    });
  };
};

/** Where items that start at `starts` are when a slide moving them all `by` is `progress` (eased, 0–1) through. */
export const slidValues = (starts: number[], by: number, progress: number): number[] =>
  starts.map((start) => start + by * progress);

/** A slide under way, which effects can stop or take to its end. */
export interface Slide {
  /** Stops it where it is. */
  cancel: () => void;
  /** Takes it to its end at once, which ends it. */
  finish: () => void;
}

/** How a slide runs. */
export interface SlideTiming {
  /** How long it takes. */
  durationMs: number;
  /** A CSS easing; linear if not given. */
  easing?: string;
}

/**
 * How one axis of a slide moves an element's floor items: the element (or its first item with a value on the axis)
 * goes to the place, and the others keep their distance from it. Items with no value on the axis stay as they are.
 * @returns the axis's slide, or undefined (after logging) if no item has a value on it or the place isn't in the scene
 */
const axisSlide = (element: Element, axis: FloorAxis, place: GameFloorPlace): AxisSlide | undefined => {
  const attribute = ATTRIBUTES[axis];
  const items = [element, ...element.querySelectorAll(`[${attribute}]`)].filter((item) => item.hasAttribute(attribute));
  // An x past the screen's edge is a keyword, which starts from wherever placement worked out it was
  const starts = items.map((item) => {
    const value = Number(item.getAttribute(attribute));
    return Number.isFinite(value) || axis !== "x" ? value : (placedFloorX(item) ?? value);
  });
  if (items.length === 0 || starts.some((start) => !Number.isFinite(start))) {
    console.warn(`item-slide: #${element.id} has no ${attribute} to slide`);
    return undefined;
  }
  const walls = wallsIn(element.closest("#game-viewport") ?? element.ownerDocument.body);
  const to = floorValue(place[axis] ?? starts[0], { current: starts[0], walls }, `item-slide.to.${axis}`);
  return to === undefined ? undefined : { attribute, items, starts, by: to - starts[0] };
};

/**
 * Starts sliding an element's floor items to a place, rewriting their floor attributes each frame. It stops, without
 * ending, if the element leaves the page.
 * @param onEnd called as it reaches the place
 * @returns the slide, or undefined (after a warning) if no axis can slide
 */
export const startSlide = (
  element: Element,
  place: GameFloorPlace,
  { durationMs, easing }: SlideTiming,
  onEnd: () => void,
): Slide | undefined => {
  const axes = (Object.keys(place) as FloorAxis[])
    .map((axis) => axisSlide(element, axis, place))
    .filter((axis) => axis !== undefined);
  if (axes.length === 0) return undefined;
  const eased = easing === undefined ? (progress: number) => progress : easingFunction(easing);
  // ponytail: one animation frame loop per sliding element; share one loop if scenes slide dozens at once
  const begin = performance.now();
  let frame = 0;
  const moveTo = (progress: number) =>
    axes.forEach(({ attribute, items, starts, by }) =>
      slidValues(starts, by, eased(progress)).forEach((value, index) =>
        items[index].setAttribute(attribute, String(value)),
      ),
    );
  const unmark = markSliding(element);
  const slide: Slide = {
    cancel: () => {
      cancelAnimationFrame(frame);
      unmark();
    },
    finish: () => {
      cancelAnimationFrame(frame);
      moveTo(1);
      unmark();
      onEnd();
    },
  };
  const step = () => {
    if (!element.isConnected) return unmark();
    const progress = durationMs > 0 ? (performance.now() - begin) / durationMs : 1;
    if (progress >= 1) slide.finish();
    else {
      moveTo(progress);
      frame = requestAnimationFrame(step);
    }
  };
  step();
  return slide;
};
