import { describe, expect, it } from "vitest";
import { edgeOf, handsOf, type HandPixel } from "../src/vision/HandClumps";

/** A square of hand pixels around a centre, `lefts` of them labelled left and the rest right. */
const square = (cx: number, cy: number, lefts: number): HandPixel[] =>
  Array.from({ length: 25 }, (_, i) => ({ x: cx - 2 + (i % 5), y: cy - 2 + Math.floor(i / 5), left: i < lefts }));

describe("handsOf", () => {
  it("finds nothing in no pixels", () => {
    expect(handsOf([], 30)).toEqual({ leftHand: null, rightHand: null });
  });

  it("names two clumps by most of their labels", () => {
    expect(handsOf([...square(100, 50, 20), ...square(300, 60, 5)], 30)).toEqual({
      leftHand: { x: 100, y: 50 },
      rightHand: { x: 300, y: 60 },
    });
  });

  it("gives two clumps different names even when both are labelled the same", () => {
    const hands = handsOf([...square(100, 50, 25), ...square(300, 60, 15)], 30);
    expect(hands).toEqual({ leftHand: { x: 100, y: 50 }, rightHand: { x: 300, y: 60 } });
  });

  it("finds two hands, not a point between them, when one label covers both", () => {
    const hands = handsOf([...square(100, 50, 25), ...square(300, 50, 25)], 30);
    expect([hands.leftHand?.x, hands.rightHand?.x].sort()).toEqual([100, 300]);
  });

  it("takes clumps nearer than the gap as one hand, named by most of the labels", () => {
    expect(handsOf([...square(100, 50, 5), ...square(110, 50, 5)], 30)).toEqual({
      leftHand: null,
      rightHand: { x: 105, y: 50 },
    });
  });

  describe("at the picture's edge", () => {
    const edge = edgeOf(400, 200);

    it("drops a hand with a pixel on any edge, and keeps the other", () => {
      for (const [x, y] of [
        [2, 100],
        [397, 100],
        [200, 2],
        [200, 197],
      ]) {
        const hands = handsOf([...square(x, y, 25), ...square(x < 200 ? 300 : 100, 100, 0)], 30, edge);
        expect([hands.leftHand, hands.rightHand].filter((hand) => hand !== null)).toHaveLength(1);
      }
    });

    it("names the hand that is left by its own labels", () => {
      expect(handsOf([...square(100, 2, 25), ...square(300, 100, 25)], 30, edge)).toEqual({
        leftHand: { x: 300, y: 100 },
        rightHand: null,
      });
    });

    it("drops one hand split into two close clumps when either touches the edge", () => {
      expect(handsOf([...square(100, 2, 5), ...square(110, 4, 5)], 30, edge)).toEqual({
        leftHand: null,
        rightHand: null,
      });
    });

    it("keeps hands clear of the edge", () => {
      expect(handsOf([...square(100, 50, 20), ...square(300, 60, 5)], 30, edge)).toEqual({
        leftHand: { x: 100, y: 50 },
        rightHand: { x: 300, y: 60 },
      });
    });

    it("counts the edge of the part shown, and beyond it, as the edge", () => {
      const shown = edgeOf(400, 200, { left: 0.25, top: 0.25, right: 1, bottom: 1 });
      expect(shown({ x: 100, y: 100 })).toBe(true);
      expect(shown({ x: 50, y: 100 })).toBe(true);
      expect(shown({ x: 200, y: 50 })).toBe(true);
      expect(shown({ x: 200, y: 100 })).toBe(false);
    });
  });
});
