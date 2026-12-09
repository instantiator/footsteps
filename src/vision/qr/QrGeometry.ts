import type { Point } from "../VisionTypes";
import type { QrCorners } from "./QrWorkerProtocol";

/** A code's corners by where they are on screen, so an element drawn on them stays as upright as it can. */
export interface ScreenCorners {
  /** The corner nearest the screen's top left. */
  topLeft: Point;
  /** The corner nearest the screen's top right. */
  topRight: Point;
  /** The corner nearest the screen's bottom left. */
  bottomLeft: Point;
  /** The corner nearest the screen's bottom right. */
  bottomRight: Point;
}

/** Twice the polygon's signed area: positive when its points run clockwise on screen (y down). */
const doubleArea = (points: Point[]): number =>
  points.reduce((sum, a, i) => {
    const b = points[(i + 1) % points.length];
    return sum + a.x * b.y - b.x * a.y;
  }, 0);

/**
 * The corners by screen position: turned clockwise on screen (a mirrored picture runs them the other way), then
 * started at the corner whose top edge runs most nearly left to right.
 */
export const screenCorners = (corners: QrCorners): ScreenCorners => {
  const [a, b, c, d] = corners;
  const clockwise = doubleArea(corners) >= 0 ? corners : [a, d, c, b];
  const across = (i: number) => {
    const [from, to] = [clockwise[i], clockwise[(i + 1) % 4]];
    return (to.x - from.x) / Math.hypot(to.x - from.x, to.y - from.y);
  };
  const start = [0, 1, 2, 3].reduce((best, i) => (across(i) > across(best) ? i : best), 0);
  const at = (offset: number) => clockwise[(start + offset) % 4];
  return { topLeft: at(0), topRight: at(1), bottomRight: at(2), bottomLeft: at(3) };
};

/** The centre of a code: the average of its corners. */
export const centreOf = (corners: QrCorners): Point => ({
  x: corners.reduce((sum, { x }) => sum + x, 0) / 4,
  y: corners.reduce((sum, { y }) => sum + y, 0) / 4,
});

/** The texts as one line of CSV, quoting any with a comma, quote or line break. */
export const toCsv = (texts: string[]): string =>
  texts.map((text) => (/[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text)).join(",");

/** The corners in the code's own order, top left first: as received, or by screen position. */
export const cornersOf = (corners: QrCorners, fixOrientation: boolean): QrCorners => {
  if (!fixOrientation) return corners;
  const { topLeft, topRight, bottomRight, bottomLeft } = screenCorners(corners);
  return [topLeft, topRight, bottomRight, bottomLeft];
};

/** Keeps the part of a polygon on the inner side of one edge of a rectangle (Sutherland–Hodgman). */
const clipTo = (points: Point[], inside: (p: Point) => boolean, cross: (a: Point, b: Point) => Point): Point[] =>
  points.flatMap((current, i) => {
    const previous = points[(i + points.length - 1) % points.length];
    if (inside(current)) return inside(previous) ? [current] : [cross(previous, current), current];
    return inside(previous) ? [cross(previous, current)] : [];
  });

/** Where the segment a→b crosses x = `x`. */
const atX = (x: number) => (a: Point, b: Point) => ({ x, y: a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) });

/** Where the segment a→b crosses y = `y`. */
const atY = (y: number) => (a: Point, b: Point) => ({ x: a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y), y });

/** How much of the rectangle the code covers, from 0 to 1. */
export const quadRectOverlap = (corners: QrCorners, { left, top, right, bottom }: Edges): number => {
  const area = (right - left) * (bottom - top);
  if (area <= 0) return 0;
  let clipped: Point[] = corners;
  clipped = clipTo(clipped, (p) => p.x >= left, atX(left));
  clipped = clipTo(clipped, (p) => p.x <= right, atX(right));
  clipped = clipTo(clipped, (p) => p.y >= top, atY(top));
  clipped = clipTo(clipped, (p) => p.y <= bottom, atY(bottom));
  return clipped.length < 3 ? 0 : Math.min(Math.abs(doubleArea(clipped)) / 2 / area, 1);
};

/** The distance from a point to the nearest point of a segment. */
const toSegment = (p: Point, a: Point, b: Point): number => {
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.min(Math.max(((p.x - a.x) * dx + (p.y - a.y) * dy) / length, 0), 1);
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

/** The distance from a point to the nearest part of the code: 0 inside it. */
export const distanceToQuad = (p: Point, corners: QrCorners): number => {
  const sides = corners.map((a, i) => {
    const b = corners[(i + 1) % 4];
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  });
  if (sides.every((side) => side >= 0) || sides.every((side) => side <= 0)) return 0;
  return Math.min(...corners.map((a, i) => toSegment(p, a, corners[(i + 1) % 4])));
};

/** The furthest any corner has moved between two placings of a code. */
export const maxCornerShift = (from: QrCorners, to: QrCorners): number =>
  Math.max(...from.map((a, i) => Math.hypot(to[i].x - a.x, to[i].y - a.y)));

/** Whether a code's text matches a `code` setting; any text matches a missing one. */
export const matchesCode = (text: string, code: string | undefined): boolean => {
  if (code === undefined) return true;
  const pattern = codePattern(code);
  return typeof pattern === "string" ? text === pattern : pattern.test(text);
};

/** A rectangle by its edges. */
export interface Edges {
  /** The left edge. */
  left: number;
  /** The top edge. */
  top: number;
  /** The right edge. */
  right: number;
  /** The bottom edge. */
  bottom: number;
}

/** Compiled `/regex/flags` code patterns, so each compiles once. */
const PATTERNS = new Map<string, RegExp>();

/**
 * What a `code` setting matches: the exact text, or a regular expression written `/pattern/flags`.
 * @throws if it is written as a regular expression that doesn't compile
 */
export const codePattern = (code: string): string | RegExp => {
  const regex = /^\/(.*)\/([a-z]*)$/s.exec(code);
  if (!regex) return code;
  const known = PATTERNS.get(code);
  if (known) return known;
  const pattern = new RegExp(regex[1], regex[2]);
  PATTERNS.set(code, pattern);
  return pattern;
};
