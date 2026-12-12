/** The floor depth attribute an item slide moves. */
const FLOOR_Y = "data-floor-y";

/**
 * Where each floor item an element holds (the element first, if it is one) is at some point through a slide: the
 * element goes steadily from where it is to `to`, and the others keep their distance from it.
 * @param starts each item's `data-floor-y` as the slide starts
 * @param progress how far through the slide (0–1)
 */
export const slidDepths = (starts: number[], to: number, progress: number): number[] => {
  const by = (to - starts[0]) * Math.min(Math.max(progress, 0), 1);
  return starts.map((start) => start + by);
};

/** A slide under way, which effects can stop or take to its end. */
export interface Slide {
  /** Stops it where it is. */
  cancel: () => void;
  /** Takes it to its end at once, which ends it. */
  finish: () => void;
}

/**
 * Starts sliding an element's floor items to a depth, rewriting their `data-floor-y` each frame. It stops, without
 * ending, if the element leaves the page.
 * @param onEnd called as it reaches the depth
 * @returns the slide, or undefined (after a warning) if the element holds no floor items
 */
export const startSlide = (element: Element, to: number, durationMs: number, onEnd: () => void): Slide | undefined => {
  const items = [element, ...element.querySelectorAll(`[${FLOOR_Y}]`)].filter((item) => item.hasAttribute(FLOOR_Y));
  const starts = items.map((item) => Number(item.getAttribute(FLOOR_Y)));
  if (items.length === 0 || starts.some((start) => !Number.isFinite(start))) {
    console.warn(`item-slide: #${element.id} has no data-floor-y to slide`);
    return undefined;
  }
  // ponytail: one animation frame loop per sliding element; share one loop if scenes slide dozens at once
  const begin = performance.now();
  let frame = 0;
  const place = (progress: number) =>
    slidDepths(starts, to, progress).forEach((y, index) => items[index].setAttribute(FLOOR_Y, String(y)));
  const slide: Slide = {
    cancel: () => cancelAnimationFrame(frame),
    finish: () => {
      cancelAnimationFrame(frame);
      place(1);
      onEnd();
    },
  };
  const step = () => {
    if (!element.isConnected) return;
    const progress = durationMs > 0 ? (performance.now() - begin) / durationMs : 1;
    if (progress >= 1) slide.finish();
    else {
      place(progress);
      frame = requestAnimationFrame(step);
    }
  };
  step();
  return slide;
};
