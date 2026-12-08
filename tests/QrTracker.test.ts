import { describe, expect, it } from "vitest";
import { QrTracker } from "../src/vision/qr/QrTracker";
import type { QrCorners, QrDetection } from "../src/vision/qr/QrWorkerProtocol";

/** A 10-pixel square code with its top left at (x, y). */
const square = (x: number, y: number): QrCorners => [
  { x, y },
  { x: x + 10, y },
  { x: x + 10, y: y + 10 },
  { x, y: y + 10 },
];

const code = (text: string, x: number, y = 0): QrDetection => ({ text, corners: square(x, y) });

describe("QrTracker", () => {
  it("keeps a code's id while it is seen, and gives new codes new ids in the order they appeared", () => {
    const tracker = new QrTracker(1000);
    const first = tracker.update([code("a", 0)], 0);
    const next = tracker.update([code("b", 100), code("a", 2)], 100);
    expect(next.map(({ id, text }) => [id, text])).toEqual([
      [first[0].id, "a"],
      [first[0].id + 1, "b"],
    ]);
  });

  it("holds an unseen code where it was until holdMs has passed, then drops it", () => {
    const tracker = new QrTracker(1000);
    tracker.update([code("a", 0)], 0);
    expect(tracker.update([], 1000)).toEqual([expect.objectContaining({ text: "a", corners: square(0, 0) })]);
    expect(tracker.update([], 1001)).toEqual([]);
  });

  it("gives a code that comes back after it was gone a new id", () => {
    const tracker = new QrTracker(100);
    const [before] = tracker.update([code("a", 0)], 0);
    tracker.update([], 200);
    const [after] = tracker.update([code("a", 0)], 300);
    expect(after.id).not.toBe(before.id);
  });

  it("follows two copies of the same text separately, each by the nearest", () => {
    const tracker = new QrTracker(1000);
    const [left, right] = tracker.update([code("a", 0), code("a", 200)], 0);
    const next = tracker.update([code("a", 205), code("a", 3)], 100);
    const at = (id: number) => next.find((tracked) => tracked.id === id)?.corners[0].x;
    expect(at(left.id)).toBeLessThan(10);
    expect(at(right.id)).toBeGreaterThan(190);
  });

  it("never matches a code to one with different text", () => {
    const tracker = new QrTracker(1000);
    const [a] = tracker.update([code("a", 0)], 0);
    const next = tracker.update([code("b", 0)], 100);
    expect(next.map(({ id }) => id)).toEqual([a.id, a.id + 1]);
  });

  it("smooths small jitters in the corners", () => {
    const tracker = new QrTracker(1000);
    tracker.update([code("a", 0)], 0);
    const [jittered] = tracker.update([code("a", 2)], 33);
    expect(jittered.corners[0].x).toBeGreaterThan(0);
    expect(jittered.corners[0].x).toBeLessThan(2);
  });
});
