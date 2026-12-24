import { useEffect, type RefObject } from "react";
import { floorToViewport, maskRectForElement, type FloorView, type Rect } from "../../camera/FloorGeometry";
import type { Point } from "../../../vision/VisionTypes";
import type { AttachedPlayer } from "../scene/PlayerAttachments";
import { isSliding, startSlide } from "../effects/ItemSlide";
import { numberOf } from "./FloorSurfacePlacement";
import type { FloorAxis } from "./FloorValues";
import {
  REMAIN_VISIBLE_ATTRIBUTE,
  clearestOffset,
  needsToMove,
  parseRemainVisible,
  rectObscurer,
  type Obscurer,
  type Offset,
  type Placement,
  type RemainVisible,
} from "./RemainVisible";

/** How often items that must remain visible look at what obscures them, in milliseconds. */
const CHECK_MS = 100;

/** The floor attribute for each axis. */
const ATTRIBUTES: Record<FloorAxis, string> = { x: "data-floor-x", y: "data-floor-y", z: "data-floor-height" };

/** Where an item that has moved aside stands at home, and its attributes as its template wrote them. */
interface Dodge {
  home: Offset;
  template: Record<FloorAxis, string | null>;
}

/** Items that have moved aside, by element. */
const dodges = new WeakMap<Element, Dodge>();

/** An element's floor attributes as written, on each axis. */
const attributesOf = (element: Element): Record<FloorAxis, string | null> => ({
  x: element.getAttribute(ATTRIBUTES.x),
  y: element.getAttribute(ATTRIBUTES.y),
  z: element.getAttribute(ATTRIBUTES.z),
});

/** Where an element stands, as numbers; undefined unless its x and y are numbers. */
const floorOf = (element: Element): Offset | undefined => {
  const { x, y, z } = attributesOf(element);
  const [fx, fy] = [numberOf(x), numberOf(y)];
  return fx === undefined || fy === undefined ? undefined : { x: fx, y: fy, z: numberOf(z) ?? 0 };
};

/**
 * Callbacks for a template re-render's morph that keep items moved aside where they went, while their template still
 * puts them at the same home. A template that moves one puts it where it says, and it forgets it moved aside.
 */
export const keepDodges = () => {
  const before = new Map<Node, Record<FloorAxis, string | null>>();
  return {
    /** Notes where a moved-aside item stands before the morph rewrites it. */
    beforeNodeMorphed: (node: Node): void => {
      if (node instanceof Element && dodges.has(node)) before.set(node, attributesOf(node));
    },
    /** Puts a moved-aside item back where it went, if its template still says the same. */
    afterNodeMorphed: (node: Node): void => {
      const dodge = node instanceof Element ? dodges.get(node) : undefined;
      const was = before.get(node);
      if (!(node instanceof Element) || !dodge || !was) return;
      const now = attributesOf(node);
      const axes = Object.keys(ATTRIBUTES) as FloorAxis[];
      if (axes.some((axis) => now[axis] !== dodge.template[axis])) return void dodges.delete(node);
      axes.forEach((axis) => {
        const value = was[axis];
        if (value !== null) node.setAttribute(ATTRIBUTES[axis], value);
      });
    },
  };
};

/** One block of mask pixels per this many across and down, counted as one, so a silhouette is cheap to sum. */
const BLOCK = 4;

/**
 * Counts of a silhouette's blocks above and left of each block, so that any rectangle of it is summed in four reads.
 * ponytail: samples one pixel per {@link BLOCK}² block; count every pixel if thin limbs are missed.
 */
const integralOf = ({ mask, width, height }: AttachedPlayer): { sums: Uint32Array; across: number } => {
  const across = Math.ceil(width / BLOCK) + 1;
  const down = Math.ceil(height / BLOCK) + 1;
  const sums = new Uint32Array(across * down);
  for (let by = 1; by < down; by++) {
    let row = 0;
    for (let bx = 1; bx < across; bx++) {
      row += mask[(by - 1) * BLOCK * width + (bx - 1) * BLOCK] === 1 ? 1 : 0;
      sums[by * across + bx] = sums[(by - 1) * across + bx] + row;
    }
  }
  return { sums, across };
};

/** A camera player as an obscurer: the square pixels of a box their silhouette covers. */
const silhouetteObscurer = (player: AttachedPlayer, canvas: Rect, mirrored: boolean, depth: number): Obscurer => {
  const { sums, across } = integralOf(player);
  const pixelArea = ((canvas.right - canvas.left) / player.width) * ((canvas.bottom - canvas.top) / player.height);
  return {
    depth,
    covers: (box) => {
      const { left, top, right, bottom } = maskRectForElement(box, canvas, player, mirrored);
      const [x0, y0] = [Math.floor(left / BLOCK), Math.floor(top / BLOCK)];
      const [x1, y1] = [Math.ceil(right / BLOCK), Math.ceil(bottom / BLOCK)];
      const at = (bx: number, by: number) => sums[by * across + bx];
      return (at(x1, y1) - at(x0, y1) - at(x1, y0) + at(x0, y0)) * BLOCK * BLOCK * pixelArea;
    },
  };
};

/** What players and the pointer's feet are, for what they obscure. */
export interface PlayersNow {
  /** Each player's floor point, by number. */
  positions: RefObject<ReadonlyMap<number, Point>>;
  /** The camera's players, with their silhouettes; empty with the pointer's feet. */
  camera: RefObject<readonly AttachedPlayer[]>;
  /** Whether the camera image is drawn mirrored. */
  mirrored: boolean;
  /** How wide the pointer's feet are, in floor units, when the mouse is player 1's feet; undefined otherwise. */
  feetSize: number | undefined;
}

/** The players, and the pointer's feet, as obscurers, in screen pixels. */
const playerObscurers = (
  viewport: HTMLElement,
  toScreen: (at: Point) => Point,
  { positions, camera, mirrored, feetSize }: PlayersNow,
): Obscurer[] => {
  const footing = positions.current?.get(1);
  // The feet obscure the whole line in front of them, as a body standing there would
  const half = (feetSize ?? 0) / 2;
  const feetObscurers =
    footing && feetSize !== undefined
      ? [
          rectObscurer(
            columnOf(toScreen({ ...footing, x: footing.x - half }), toScreen({ ...footing, x: footing.x + half })),
            footing.y,
          ),
        ]
      : [];
  const cameraObscurers = (camera.current ?? []).flatMap((player) => {
    const canvas = viewport.querySelector(`.playerWrapper.player-${player.number} canvas`);
    return canvas && player.position
      ? [silhouetteObscurer(player, canvas.getBoundingClientRect(), mirrored, player.position.y)]
      : [];
  });
  return [...feetObscurers, ...cameraObscurers];
};

/** The column of screen between two points, from its top to its bottom. */
const columnOf = (from: Point, to: Point): Rect => ({
  left: Math.min(from.x, to.x),
  right: Math.max(from.x, to.x),
  top: -Infinity,
  bottom: Infinity,
});

/** Whether two rectangles overlap. */
const overlaps = (a: Rect, b: Rect): boolean =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

/** An item that must remain visible, as one check sees it. */
interface Candidate {
  element: HTMLElement;
  config: RemainVisible;
  box: Rect;
  floor: Offset;
}

/**
 * How an item stands and is measured: its offset from home, and its box elsewhere, moved by how far the floor's
 * perspective moves its anchor. ponytail: the box keeps its size off its own floor row; project its quad if y ranges
 * grow large.
 */
const placementOf = ({ element, box, floor }: Candidate, toScreen: (at: Point) => Point): Placement => {
  const home = dodges.get(element)?.home ?? floor;
  const now = toScreen(floor);
  const pixelsPerUnit = Math.abs(toScreen({ ...floor, x: floor.x + 1 }).x - now.x);
  return {
    offset: { x: floor.x - home.x, y: floor.y - home.y, z: floor.z - home.z },
    homeDepth: home.y,
    pixelsPerUnit,
    boxAt: (offset) => {
      const to = toScreen({ x: home.x + offset.x, y: home.y + offset.y });
      const dz = (home.z + offset.z - floor.z) * pixelsPerUnit;
      const [dx, dy] = [to.x - now.x, to.y - now.y - dz];
      return { left: box.left + dx, right: box.right + dx, top: box.top + dy, bottom: box.bottom + dy };
    },
  };
};

/** Items moving aside now, and those that have just stopped, which wait a check so others can move first. */
interface Moves {
  moving: WeakSet<Element>;
  resting: WeakSet<Element>;
}

/** Moves an item aside to an offset from home, remembering its home and template. */
const moveAside = (candidate: Candidate, placement: Placement, to: Offset, moves: Moves): void => {
  const { element, config, floor } = candidate;
  const home = dodges.get(element)?.home ?? floor;
  if (!dodges.has(element)) dodges.set(element, { home, template: attributesOf(element) });
  const distance = Math.hypot(to.x - placement.offset.x, to.y - placement.offset.y, to.z - placement.offset.z);
  const durationMs = config.durationMs ?? (1000 * distance) / config.speed;
  const axes = (Object.keys(ATTRIBUTES) as FloorAxis[]).filter((axis) => to[axis] !== placement.offset[axis]);
  if (axes.includes("z") && !element.hasAttribute(ATTRIBUTES.z)) element.setAttribute(ATTRIBUTES.z, "0");
  const place = Object.fromEntries(axes.map((axis) => [axis, home[axis] + to[axis]]));
  moves.moving.add(element);
  const settle = () => {
    moves.moving.delete(element);
    moves.resting.add(element);
  };
  if (!startSlide(element, place, { durationMs, easing: "ease-in-out" }, settle)) settle();
};

/** One look at every item that must remain visible: each that is obscured moves to the nearest clear place. */
const check = (viewport: HTMLElement, view: FloorView, players: PlayersNow, moves: Moves): void => {
  const elements = Array.from(viewport.querySelectorAll<HTMLElement>(`[${REMAIN_VISIBLE_ATTRIBUTE}]`));
  if (elements.length === 0) return;
  const screen = viewport.getBoundingClientRect();
  /** A floor point's place on the screen, in client pixels. */
  const toScreen = (at: Point): Point => {
    const { x, y } = floorToViewport(view, at);
    return { x: screen.left + x * screen.width, y: screen.top + y * screen.height };
  };
  // Every box is read before anything moves, so the layout is worked out once a check
  const shown = (element: Element, box: Rect) =>
    !isSliding(element) &&
    overlaps(box, screen) &&
    element.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const candidates = elements.flatMap((element): Candidate[] => {
    const config = parseRemainVisible(element);
    const floor = floorOf(element);
    const box = element.getBoundingClientRect();
    if (isSliding(element) && !moves.moving.has(element)) dodges.delete(element);
    return config && floor && shown(element, box) ? [{ element, config, box, floor }] : [];
  });
  if (candidates.length === 0) return;
  const forPlayers = candidates.some(({ config }) => config.players)
    ? playerObscurers(viewport, toScreen, players)
    : [];
  const elementObscurers = new Map<string, { element: Element; obscurer: Obscurer }[]>();
  const obscurersFor = (selector: string) => {
    const found =
      elementObscurers.get(selector) ??
      Array.from(viewport.querySelectorAll(selector)).flatMap((element) => {
        const box = element.getBoundingClientRect();
        const depth = numberOf(element.getAttribute(ATTRIBUTES.y));
        return depth !== undefined && shown(element, box) ? [{ element, obscurer: rectObscurer(box, depth) }] : [];
      });
    elementObscurers.set(selector, found);
    return found;
  };
  for (const candidate of candidates) {
    const { element, config } = candidate;
    if (moves.resting.has(element)) {
      moves.resting.delete(element);
      continue;
    }
    const others = config.selector === undefined ? [] : obscurersFor(config.selector);
    const obscurers = [
      ...(config.players ? forPlayers : []),
      ...others.filter((other) => other.element !== element && !isSliding(other.element)).map((o) => o.obscurer),
    ];
    const placement = placementOf(candidate, toScreen);
    if (!needsToMove(placement, config, obscurers)) continue;
    const to = clearestOffset(placement, config, obscurers);
    if (to) moveAside(candidate, placement, to, moves);
  }
};

/**
 * Moves each floor item with `data-remain-visible` aside, within its range, when a player, the pointer's feet or an
 * element it is sensitive to obscures it, while a 2.5D scene shows. An item sliding, off screen or hidden is left
 * alone, and doesn't obscure others. See `docs/templating.2.5D.md`.
 * @param view the floor shown, or undefined in a 2D scene, where nothing moves
 */
export function useRemainVisible(
  viewportRef: RefObject<HTMLElement | null>,
  view: FloorView | undefined,
  players: PlayersNow,
): void {
  const { positions, camera, mirrored, feetSize } = players;
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || !view) return;
    const moves: Moves = { moving: new WeakSet(), resting: new WeakSet() };
    const timer = setInterval(() => check(viewport, view, { positions, camera, mirrored, feetSize }, moves), CHECK_MS);
    return () => clearInterval(timer);
  }, [viewportRef, view, positions, camera, mirrored, feetSize]);
}
