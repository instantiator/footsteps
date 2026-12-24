import {
  GAME_SCREEN_EDGES,
  type GameFloorLimits,
  type GameFloorPlace,
  type GameScreenEdge,
} from "../../../entities/data/scenes/GameEffectData";
import { placedFloorX, placedScreenEdge } from "../layout/FloorPlacement";
import { floorValue, type FloorAxis } from "../layout/FloorValues";
import { wallsIn, type SceneWalls } from "../weather/WeatherExtent";
import { easingFunction } from "./EasingProbe";

/** The floor attribute an item slide moves on each axis. */
export const ATTRIBUTES: Record<FloorAxis, string> = { x: "data-floor-x", y: "data-floor-y", z: "data-floor-height" };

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

/** An element's floor attributes as written, on each axis. */
export const attributesOf = (element: Element): Record<FloorAxis, string | null> => ({
  x: element.getAttribute(ATTRIBUTES.x),
  y: element.getAttribute(ATTRIBUTES.y),
  z: element.getAttribute(ATTRIBUTES.z),
});

/** Each slid item's floor attributes as its template wrote them, before its first slide. */
const templates = new WeakMap<Element, Record<FloorAxis, string | null>>();

/** Whether an item has slid from where its template puts it, and its template hasn't moved it since. */
export const hasSlid = (element: Element): boolean => templates.has(element);

/**
 * Callbacks for a template re-render's morph that keep slid items where their slides took them, while their template
 * still says the same. A template that moves one puts it where it says, and it forgets it slid.
 */
export const keepSlides = () => {
  const before = new Map<Node, Record<FloorAxis, string | null>>();
  return {
    /** Notes where a slid item stands before the morph rewrites it. */
    beforeNodeMorphed: (node: Node): void => {
      if (node instanceof Element && templates.has(node)) before.set(node, attributesOf(node));
    },
    /** Puts a slid item back where it went, if its template still says the same. */
    afterNodeMorphed: (node: Node): void => {
      const template = node instanceof Element ? templates.get(node) : undefined;
      const was = before.get(node);
      if (!(node instanceof Element) || !template || !was) return;
      const now = attributesOf(node);
      const axes = Object.keys(ATTRIBUTES) as FloorAxis[];
      if (axes.some((axis) => now[axis] !== template[axis])) return void templates.delete(node);
      axes.forEach((axis) => {
        const value = was[axis];
        if (value !== null) node.setAttribute(ATTRIBUTES[axis], value);
      });
    },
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

/** Where a slide goes, and how far it may go on each axis. */
interface SlideTo {
  to: GameFloorPlace;
  atLeast?: GameFloorLimits;
  atMost?: GameFloorLimits;
}

/** Every screen edge, of any axis. */
const SCREEN_EDGES: readonly string[] = [...GAME_SCREEN_EDGES.x, ...GAME_SCREEN_EDGES.z];

/** Whether a limit names a screen edge. */
const isScreenEdge = (limit: unknown): limit is GameScreenEdge =>
  typeof limit === "string" && SCREEN_EDGES.includes(limit);

/**
 * Where an item may go no further than, on one axis: a screen edge where placement last drew it, or a floor value.
 * Undefined, so no limit, if there is none on the axis or placement hasn't drawn the item.
 */
const limitOf = (
  item: Element,
  limit: GameFloorLimits[FloorAxis],
  walls: SceneWalls,
  where: string,
): number | undefined => {
  if (limit === undefined) return undefined;
  return isScreenEdge(limit) ? placedScreenEdge(item, limit) : floorValue(limit, { walls }, where);
};

/**
 * How one axis of a slide moves an element's floor items: the element (or its first item with a value on the axis)
 * goes to the place, and the others keep their distance from it. Items with no value on the axis stay as they are.
 * @returns the axis's slide, or undefined (after logging) if no item has a value on it or the place isn't in the scene
 */
const axisSlide = (
  element: Element,
  axis: FloorAxis,
  { to: place, atLeast, atMost }: SlideTo,
): AxisSlide | undefined => {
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
  if (to === undefined) return undefined;
  // ponytail: the limits are where the item is now on the other axes; work them out at its end if it slides on those too
  const least = limitOf(items[0], atLeast?.[axis], walls, `item-slide.atLeast.${axis}`) ?? -Infinity;
  const most = limitOf(items[0], atMost?.[axis], walls, `item-slide.atMost.${axis}`) ?? Infinity;
  return { attribute, items, starts, by: Math.min(Math.max(to, least), most) - starts[0] };
};

/**
 * Starts sliding an element's floor items to a place, rewriting their floor attributes each frame. It stops, without
 * ending, if the element leaves the page.
 * @param move where it goes, and its limits on each axis, which also slide an axis not in the place back within them
 * @param onEnd called as it reaches the place
 * @returns the slide, or undefined (after a warning) if no axis can slide
 */
export const startSlide = (
  element: Element,
  move: SlideTo,
  { durationMs, easing }: SlideTiming,
  onEnd: () => void,
): Slide | undefined => {
  const named = new Set([move.to, move.atLeast ?? {}, move.atMost ?? {}].flatMap((axes) => Object.keys(axes)));
  const axes = ([...named] as FloorAxis[])
    .map((axis) => axisSlide(element, axis, move))
    .filter((axis) => axis !== undefined);
  if (axes.length === 0) return undefined;
  for (const { items } of axes)
    for (const item of items) if (!templates.has(item)) templates.set(item, attributesOf(item));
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
