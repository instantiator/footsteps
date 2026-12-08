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
