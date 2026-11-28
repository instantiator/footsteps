/**
 * Hands from a segmenter's hand pixels, whatever their left and right labels say. BodyPix often mixes those labels,
 * worst from behind (camera session 1, F5): both points land on one hand, a label hops to the other hand, or one label
 * covers both and its centre lands between them. Where the pixels are is reliable, so they are split into two clumps,
 * and only the naming uses the labels.
 */
import _ from "lodash";
import type { FrameRect, KeyPoints, Point } from "./VisionTypes";

/** A pixel labelled as a hand. */
export interface HandPixel {
  /** Its column. */
  x: number;
  /** Its row. */
  y: number;
  /** Whether the segmenter called it the left hand. */
  left: boolean;
}

/** Rounds of 2-means: hand pixels settle into their two clumps within a few. */
const ROUNDS = 5;

/** The mean of some pixels, rounded, and how many of them say left rather than right. */
const summary = (pixels: HandPixel[]): { centre: Point; votes: number } => {
  let [x, y, votes] = [0, 0, 0];
  for (const pixel of pixels) {
    x += pixel.x;
    y += pixel.y;
    votes += pixel.left ? 1 : -1;
  }
  return { centre: { x: Math.round(x / pixels.length), y: Math.round(y / pixels.length) }, votes };
};

/** The pixels split between two centres, each to the nearer, by 2-means from the leftmost and rightmost pixels. */
const twoClumps = (pixels: HandPixel[]): [HandPixel[], HandPixel[]] => {
  let centres: Point[] = [_.minBy(pixels, "x") ?? pixels[0], _.maxBy(pixels, "x") ?? pixels[0]];
  let clumps: [HandPixel[], HandPixel[]] = [pixels, []];
  for (let round = 0; round < ROUNDS; round++) {
    const near = (pixel: HandPixel, centre: Point) => (pixel.x - centre.x) ** 2 + (pixel.y - centre.y) ** 2;
    clumps = [[], []];
    for (const pixel of pixels) clumps[near(pixel, centres[0]) <= near(pixel, centres[1]) ? 0 : 1].push(pixel);
    if (clumps[1].length === 0) break;
    centres = clumps.map((clump) => summary(clump).centre);
  }
  return clumps;
};

/** A hand's centre and votes, or none if any of its pixels is on the picture's edge, where a hand may run past it. */
const inPicture = (pixels: HandPixel[], isEdge: (pixel: HandPixel) => boolean) =>
  pixels.some(isEdge) ? undefined : summary(pixels);

/** One hand, named by most of its labels. */
const oneHand = (hand: { centre: Point; votes: number } | undefined): Pick<KeyPoints, "leftHand" | "rightHand"> => {
  if (!hand) return { leftHand: null, rightHand: null };
  return hand.votes > 0 ? { leftHand: hand.centre, rightHand: null } : { leftHand: null, rightHand: hand.centre };
};

/**
 * The hands in some hand pixels: two clumps further apart than `minGap` are two hands, each named by most of its
 * labels and never both the same; closer, they are one hand, named by most of all the labels. A tie names the
 * image's left clump the right hand, as a person facing the camera shows it. A hand with a pixel on the edge is
 * dropped: raised past the picture, its marker would stick to the edge (camera session 2, G3).
 * @param minGap the least distance between two hands' centres, in pixels
 * @param isEdge whether a pixel is on the edge of the picture, or of the part of it shown
 */
export const handsOf = (
  pixels: HandPixel[],
  minGap: number,
  isEdge: (pixel: HandPixel) => boolean = () => false,
): Pick<KeyPoints, "leftHand" | "rightHand"> => {
  if (pixels.length === 0) return { leftHand: null, rightHand: null };
  const clumps = twoClumps(pixels);
  const [a, b] = clumps.map((clump) => (clump.length > 0 ? summary(clump) : undefined));
  if (!a || !b || Math.hypot(a.centre.x - b.centre.x, a.centre.y - b.centre.y) < minGap) {
    return oneHand(inPicture(pixels, isEdge));
  }
  const [shownA, shownB] = clumps.map((clump) => inPicture(clump, isEdge));
  if (!shownA || !shownB) return oneHand(shownA ?? shownB);
  // `a` is on the image's left, as it grew from the leftmost pixel
  return a.votes > b.votes ? { leftHand: a.centre, rightHand: b.centre } : { leftHand: b.centre, rightHand: a.centre };
};

/**
 * Whether a pixel is on the edge of the picture, or of the part of it shown, or outside that part.
 * @param shown the part of the picture shown, in fractions of its size; all of it if not given
 */
export const edgeOf = (width: number, height: number, shown?: FrameRect) => {
  const [left, right] = [Math.round((shown?.left ?? 0) * width), Math.round((shown?.right ?? 1) * width) - 1];
  const [top, bottom] = [Math.round((shown?.top ?? 0) * height), Math.round((shown?.bottom ?? 1) * height) - 1];
  return ({ x, y }: Point): boolean => x <= left || x >= right || y <= top || y >= bottom;
};
