import { useEffect, useMemo, type RefObject } from "react";
import { chosenFloorSize } from "../../camera/FloorCalibration";
import type { FloorSize } from "../../camera/FloorSize";
import { matrix3dFor } from "../../camera/FloorSurfaces";
import {
  BEYOND_VIEWPORT,
  beyondViewportX,
  screenEdgeValue,
  uprightQuad,
  type BeyondViewport,
  type UprightSize,
} from "../../camera/UprightQuad";
import useAppConfig from "../../../providers/AppConfigHook";
import { isDefined } from "../../../util/ObjectUtils";
import {
  floorHomography,
  sceneBoxOf,
  viewportToFloor,
  type FloorView,
  type MaskSize,
  type Rect,
} from "../../camera/FloorGeometry";
import type { FloorArea } from "../../camera/FloorSurfaces";
import { SPAWNED_ATTRIBUTE } from "../effects/Spawns";
import { sceneRoots } from "../logic/TemplateUtils";
import type { CameraRuleTarget } from "./PlayerInteractionHook";
import { SCENE_25D_CLASS, itemZIndex } from "../../camera/PlayerPosition";
import type { Point } from "../../../vision/VisionTypes";
import { FLOOR_AREA_ATTRIBUTE } from "./FloorSurfaceClasses";
import type { GameScreenEdge } from "../../../entities/data/scenes/GameEffectData";
import {
  numberOf,
  parseFloorArea,
  placeSurface,
  setStyle,
  SURFACE_PROPERTIES,
  SURFACE_SELECTOR,
} from "./FloorSurfacePlacement";
import { QR_PLACED_SELECTOR, QR_PROPERTIES } from "./QrProjection";

/** Where placement last stood each item given a `beyond-viewport-*` x, in floor units, for a slide to start from. */
const placedX = new WeakMap<Element, number>();

/** Where placement last stood an item whose `data-floor-x` is a `beyond-viewport-*` keyword, if it has. */
export const placedFloorX = (element: Element): number | undefined => placedX.get(element);

/** The floor, viewport and size placement last drew each item with, for working out where the screen's edges are. */
const placedSizes = new WeakMap<Element, { view: FloorView; viewport: MaskSize; upright: UprightSize }>();

/**
 * Where an item placement has drawn, at its floor y, would sit just inside a screen edge; undefined if placement
 * hasn't drawn it.
 */
export const placedScreenEdge = (element: Element, edge: GameScreenEdge): number | undefined => {
  const placed = placedSizes.get(element);
  const y = numberOf(element.getAttribute("data-floor-y"));
  return placed && isDefined(y)
    ? screenEdgeValue(placed.view, placed.viewport, { ...placed.upright, y }, edge)
    : undefined;
};

/** The selector for items placed on the floor. */
export const FLOOR_ITEM_SELECTOR = "[data-floor-y]";

/**
 * How many frames something measuring a new floor item waits for it to be placed, before going ahead anyway (as an item
 * may never be placed, without a floor to place it on).
 */
export const PLACEMENT_WAIT_FRAMES = 30;

/** Whether a floor item in a 2.5D scene is still where the layout put it, as placement hasn't reached it yet. */
export const awaitsPlacement = (element: Element): boolean =>
  element instanceof HTMLElement &&
  element.matches(FLOOR_ITEM_SELECTOR) &&
  element.closest(`.${SCENE_25D_CLASS}`) !== null &&
  !element.style.transform;

/** Where an item stands on the floor, from its `data-floor-*` attributes. */
export interface FloorItem {
  /** How far forward it stands: 0 at the back edge, 100 at the front. */
  y: number;
  /** Where across it stands, 0–100 from the screen's left; where the layout puts it if not given. */
  x?: number;
  /** The side of the screen it stands just past, in place of `x`. */
  beyond?: BeyondViewport;
  /** How high above the floor its anchor sits, in floor x units. */
  height: number;
  /** The point on the item that stands there, in CSS `transform-origin` syntax. */
  anchor: string;
  /** The band of floor y, centred on the item, that a player must stand in to interact with it; none for anywhere. */
  thickness?: number;
  /** How far it is turned about its upright axis, in degrees: 0 faces the floor's front. */
  rotate: number;
}

/** The anchor when none is given: the middle of the item's bottom edge, the point that touches the floor. */
const DEFAULT_ANCHOR = "center bottom";

/** An item's floor attributes, which come from game content; null if it has no valid `data-floor-y`. */
export const parseFloorItem = (element: Element): FloorItem | null => {
  const y = numberOf(element.getAttribute("data-floor-y"));
  if (!isDefined(y)) return null;
  const anchor = element.getAttribute("data-floor-anchor")?.trim();
  const x = element.getAttribute("data-floor-x")?.trim();
  return {
    y,
    x: numberOf(x ?? null),
    beyond: BEYOND_VIEWPORT.find((side) => side === x),
    height: numberOf(element.getAttribute("data-floor-height")) ?? 0,
    anchor: anchor === undefined || anchor === "" ? DEFAULT_ANCHOR : anchor,
    thickness: numberOf(element.getAttribute("data-floor-thickness")),
    rotate: numberOf(element.getAttribute("data-floor-rotate")) ?? 0,
  };
};

/**
 * The part of the floor a player must stand on to interact with an element, if it has one: a floor area's rectangle,
 * or the band of floor y across a thick floor item.
 */
export const floorRegionOf = (element: Element): FloorArea | undefined => {
  const area = element.closest(`[${FLOOR_AREA_ATTRIBUTE}]`);
  if (area) return parseFloorArea(area.getAttribute(FLOOR_AREA_ATTRIBUTE));
  const item = element.closest(FLOOR_ITEM_SELECTOR);
  const floor = item === null ? null : parseFloorItem(item);
  if (!isDefined(floor?.thickness)) return undefined;
  return {
    left: -Infinity,
    back: floor.y - floor.thickness / 2,
    right: Infinity,
    front: floor.y + floor.thickness / 2,
  };
};

/** Where the layout draws an element, and how much larger than laid out. */
interface LaidOut {
  /** Its top left in the viewport, in the viewport's pixels. */
  at: Point;
  /** How much larger it is drawn than laid out. */
  scale: number;
}

/** Whether a floor point is in a region. */
export const isInRegion = ({ x, y }: Point, { left, back, right, front }: FloorArea): boolean =>
  x >= left && x <= right && y >= back && y <= front;

/**
 * Where the layout draws an element's top left in the viewport, in the viewport's pixels, and how much larger it is
 * drawn than laid out: its offset parent as drawn, which counts a wrapper that moves or scales it, plus its own offset,
 * which leaves out the transform placement gives it.
 *
 * `ponytail:` a wrapper that turns or skews it is measured by its bounding box, so only moves and scales are right.
 */
export const frameIn = (element: HTMLElement, viewport: HTMLElement): LaidOut => {
  const view = viewport.getBoundingClientRect();
  const viewScale = view.width / viewport.offsetWidth || 1;
  const parent = element.offsetParent;
  // With no offset parent, or the body, offsets are from the page's top left
  const inParent = parent instanceof HTMLElement && parent !== document.body;
  const rect = inParent ? parent.getBoundingClientRect() : { left: -window.scrollX, top: -window.scrollY, width: 0 };
  const scale = inParent ? (rect.width / parent.offsetWidth || 1) / viewScale : 1;
  const [borderX, borderY] = inParent ? [parent.clientLeft, parent.clientTop] : [0, 0];
  // Scrolled back, as placement draws where the layout put it, and a scrolled scene (as a test's hover can scroll it)
  // would move what it draws
  let [scrollX, scrollY] = [0, 0];
  for (let node = element.parentElement; node && node !== viewport.parentElement; node = node.parentElement) {
    scrollX += node.scrollLeft;
    scrollY += node.scrollTop;
  }
  return {
    at: {
      x: (rect.left - view.left) / viewScale + (borderX + element.offsetLeft) * scale + scrollX,
      y: (rect.top - view.top) / viewScale + (borderY + element.offsetTop) * scale + scrollY,
    },
    scale,
  };
};

/** The properties placement sets, which it takes off again when it stops. */
const PLACEMENT_PROPERTIES = ["transform-origin", "transform", "z-index"];

/** What placing items needs beyond the floor shown. */
interface PlacementSettings {
  /** The floor's real size, so turned items keep their proportions. */
  floorSize: FloorSize;
  /** How large players are drawn, compared with life, which player-sized items follow. */
  playerScale: number;
}

/** The attribute that marks an item as sized for a person, so it is drawn at the players' scale (eg. a door). */
export const PLAYER_SIZED_ATTRIBUTE = "data-floor-player-sized";

/** Where an item given a `beyond-viewport-*` x stands, remembered for a slide to start from; undefined for others. */
const beyondX = (
  element: Element,
  { beyond, y }: FloorItem,
  { view, viewport, upright }: { view: FloorView; viewport: { width: number; height: number }; upright: UprightSize },
): number | undefined => {
  if (beyond === undefined) return undefined;
  const x = beyondViewportX(view, viewport, { ...upright, y }, beyond);
  placedX.set(element, x);
  return x;
};

/**
 * Places one item on the floor, standing in the floor's perspective: its box is drawn onto the quad
 * {@link uprightQuad} finds, from where the layout put it. Its `transform-origin` is where its anchor is drawn, so
 * effects that scale or turn it do so about the point it stands on. It sorts by its depth, each frame, so an item that
 * moves on the floor (as a slide moves it) stays in front of those behind it, among the players and every scene's
 * items in the interaction layer. Its z-index only changes as it crosses a whole floor unit.
 * @returns whether it was placed
 */
const placeItem = (element: HTMLElement, view: FloorView, viewport: HTMLElement, settings: PlacementSettings) => {
  const item = parseFloorItem(element);
  if (!item) return false;
  const size = { width: viewport.clientWidth, height: viewport.clientHeight };
  setStyle(element, "transform-origin", item.anchor);
  const [originX, originY] = getComputedStyle(element).transformOrigin.split(" ").map(parseFloat);
  if (!Number.isFinite(originX) || !Number.isFinite(originY) || size.width === 0) return false;

  const { at, scale: drawnScale } = frameIn(element, viewport);
  const scene = sceneBoxOf(view);
  const across = ((at.x + originX * drawnScale) / size.width - scene.left) / (scene.right - scene.left);
  const box = { width: element.offsetWidth, height: element.offsetHeight };
  const scale = element.hasAttribute(PLAYER_SIZED_ATTRIBUTE) ? settings.playerScale : 1;
  const upright = { box, anchor: { x: originX, y: originY }, height: item.height * scale, rotate: item.rotate, scale };
  placedSizes.set(element, { view, viewport: size, upright });
  const floor = { x: item.x ?? beyondX(element, item, { view, viewport: size, upright }) ?? 100 * across, y: item.y };
  const quad = uprightQuad(view, size, { ...upright, floor }, settings.floorSize);
  // From the viewport's pixels to the item's own, before its wrapper moves and scales them
  const shift = ({ x, y }: Point): Point => ({ x: (x - at.x) / drawnScale, y: (y - at.y) / drawnScale });
  const drawnQuad = {
    backLeft: shift(quad.backLeft),
    backRight: shift(quad.backRight),
    frontRight: shift(quad.frontRight),
    frontLeft: shift(quad.frontLeft),
  };
  const matrix = matrix3dFor(box, drawnQuad);
  if (!matrix) return false;
  // Effects turn and scale it about its origin, so that is where its anchor is drawn, not where the layout put it;
  // the matrix maps from the box's top left, so it is moved there and back about that origin
  const drawn = floorHomography(drawnQuad).toImage({ x: (100 * originX) / box.width, y: (100 * originY) / box.height });
  const [x, y] = [drawn.x.toFixed(2), drawn.y.toFixed(2)];
  setStyle(element, "transform-origin", `${x}px ${y}px`);
  setStyle(element, "transform", `translate(${-x}px, ${-y}px) ${matrix} translate(${x}px, ${y}px)`);
  setStyle(element, "z-index", String(itemZIndex(item.y)));
  return true;
};

/** The properties placement sets on an element, if it places it at all. */
const placedPropertiesOf = (element: Element): string[] => {
  if (element.matches(SURFACE_SELECTOR)) return SURFACE_PROPERTIES;
  if (element.matches(QR_PLACED_SELECTOR)) return QR_PROPERTIES;
  return element.matches(FLOOR_ITEM_SELECTOR) ? PLACEMENT_PROPERTIES : [];
};

/**
 * Callbacks for a template re-render's morph that keep each floor item, surface and element on a QR code where
 * placement put it. A morph rewrites the `style` attribute, which would drop an item back to where the layout put it
 * until the next frame, long enough for the pointer to enter or leave it. Only an element that is placed the same way after the morph keeps them,
 * as a morph can reuse an element for a different one, and a property the template now sets itself is left as it says.
 * They also keep spawned copies, which aren't in the template's markup.
 */
export const keepPlacement = () => {
  const kept = new Map<Node, { properties: string[]; values: string[] }>();
  return {
    /**
     * Notes an element's placement before the morph rewrites it.
     * @returns true, so the morph goes ahead
     */
    beforeNodeMorphed: (node: Node): boolean => {
      if (node instanceof HTMLElement) {
        const properties = placedPropertiesOf(node);
        kept.set(node, { properties, values: properties.map((property) => node.style.getPropertyValue(property)) });
      }
      return true;
    },
    /** Keeps spawned copies, which the template's markup doesn't have. */
    beforeNodeRemoved: (node: Node): boolean => !(node instanceof Element && node.hasAttribute(SPAWNED_ATTRIBUTE)),
    /** Puts an element's placement back, if it is still placed the same way. */
    afterNodeMorphed: (node: Node) => {
      const before = kept.get(node);
      if (!(node instanceof HTMLElement) || before?.properties !== placedPropertiesOf(node)) return;
      before.properties.forEach((property, index) => {
        const value = before.values[index];
        if (value !== "" && node.style.getPropertyValue(property) === "") node.style.setProperty(property, value);
      });
    },
  };
};

/** Places every floor item and draws every surface, remembering which so their styles can be taken off again. */
const placeAll = (
  viewport: HTMLElement,
  view: FloorView,
  placed: { items: Set<HTMLElement>; surfaces: Set<HTMLElement> },
  settings: PlacementSettings,
) => {
  for (const element of viewport.querySelectorAll<HTMLElement>(FLOOR_ITEM_SELECTOR)) {
    if (placeItem(element, view, viewport, settings)) placed.items.add(element);
  }
  const size = { width: viewport.clientWidth, height: viewport.clientHeight };
  if (size.width === 0 || size.height === 0) return;
  for (const element of viewport.querySelectorAll<HTMLElement>(SURFACE_SELECTOR)) {
    if (placeSurface(element, view, size, frameIn(element, viewport).at)) placed.surfaces.add(element);
  }
};

/** Says once per element that `data-depth` has gone, naming what replaced it. */
const warnOfDepthItems = (viewport: HTMLElement, warned: WeakSet<Element>) => {
  for (const element of viewport.querySelectorAll("[data-depth]")) {
    if (warned.has(element)) continue;
    warned.add(element);
    console.error(
      `${element.id ? `#${element.id}: ` : ""}data-depth is no longer supported; use data-floor-y`,
      element,
    );
  }
};

/**
 * Places the scenes' floor items, and draws their floor surfaces, while a 2.5D scene shows, every frame, as reshapes and template re-renders move them
 * or rewrite their style. Elsewhere it only reports items still using `data-depth`.
 *
 * `ponytail:` checking every item every frame is O(items); observe resizes and mutations instead if that ever shows
 * in profiles.
 * @param view the floor shown, or undefined in a 2D scene; keep it the same object while it doesn't change
 */
export function useFloorPlacement(viewportRef: RefObject<HTMLElement | null>, view: FloorView | undefined): void {
  const { playerScale, defaultFloor } = useAppConfig();
  const settings = useMemo(
    () => ({ floorSize: chosenFloorSize(defaultFloor), playerScale }),
    [playerScale, defaultFloor],
  );
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const placed = { items: new Set<HTMLElement>(), surfaces: new Set<HTMLElement>() };
    const warned = new WeakSet<Element>();
    let frame = 0;
    const place = () => {
      warnOfDepthItems(viewport, warned);
      if (view) placeAll(viewport, view, placed, settings);
      frame = requestAnimationFrame(place);
    };
    place();
    return () => {
      cancelAnimationFrame(frame);
      const clear = (elements: Set<HTMLElement>, properties: string[]) =>
        elements.forEach((element) => properties.forEach((property) => element.style.removeProperty(property)));
      clear(placed.items, PLACEMENT_PROPERTIES);
      clear(placed.surfaces, SURFACE_PROPERTIES);
    };
  }, [viewportRef, view, settings]);
}

/** Whether a floor point is on the floor. */
const onFloor = ({ x, y }: Point): boolean => x >= 0 && x <= 100 && y >= 0 && y <= 100;

/**
 * Whether no player could stand on any part of a rectangle: none of its corners or its centre is on the floor.
 * `ponytail:` five points, so a thin rectangle crossing a corner of the floor could be missed; it is a debug hint.
 * @param rect in viewport fractions
 * @param toFloor converts a viewport point to floor coordinates
 */
export const isUnreachable = ({ left, top, right, bottom }: Rect, toFloor: (point: Point) => Point): boolean =>
  ![
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
    { x: (left + right) / 2, y: (top + bottom) / 2 },
  ].some((point) => onFloor(toFloor(point)));

/** How often the debug view looks for targets no player can stand on, in milliseconds. */
const UNREACHABLE_CHECK_MS = 2000;

/** Whether a rule fires on where a player stands, so that its targets must be on the floor. */
const firesOnFeet = ({ interactions }: CameraRuleTarget): boolean =>
  interactions.some((interaction) => interaction.startsWith("foot") || interaction.startsWith("jump"));

/**
 * While debugging a 2.5D scene, warns once of each target of a foot or jump rule that isn't a floor item or floor area
 * and that no player can stand on, as the floor narrows to the back and its back corners may be out of reach.
 */
export function useUnreachableWarnings(
  viewportRef: RefObject<HTMLElement | null>,
  { view, rules, debug }: { view: FloorView | undefined; rules: CameraRuleTarget[] | undefined; debug: boolean },
): void {
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !view || !debug) return;
    const warned = new WeakSet<Element>();
    const check = () => {
      const box = viewport.getBoundingClientRect();
      const toFloor = (point: Point) => viewportToFloor(view, point);
      for (const rule of (rules ?? []).filter(firesOnFeet)) {
        const { scope, ruleIndex, selector } = rule;
        if (selector === undefined) continue;
        for (const element of sceneRoots(scope).flatMap((root) => Array.from(root.querySelectorAll(selector)))) {
          if (warned.has(element) || element.closest(`${FLOOR_ITEM_SELECTOR}, [${FLOOR_AREA_ATTRIBUTE}]`)) continue;
          const { left, top, right, bottom } = element.getBoundingClientRect();
          const fraction = (x: number, y: number) => ({ x: (x - box.left) / box.width, y: (y - box.top) / box.height });
          const [from, to] = [fraction(left, top), fraction(right, bottom)];
          if (!isUnreachable({ left: from.x, top: from.y, right: to.x, bottom: to.y }, toFloor)) continue;
          warned.add(element);
          console.warn(
            `${scope} › rules[${ruleIndex}].on.target: "${selector}" sits where no player can stand; give it data-floor-y`,
          );
        }
      }
    };
    check();
    const timer = setInterval(check, UNREACHABLE_CHECK_MS);
    return () => clearInterval(timer);
  }, [viewportRef, view, rules, debug]);
}
