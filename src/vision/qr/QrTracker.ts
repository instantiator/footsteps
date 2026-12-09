import { OneEuroFilter } from "../Tracking";
import { centreOf } from "./QrGeometry";
import type { QrCorners, QrDetection } from "./QrWorkerProtocol";

/** A code followed from scan to scan. */
export interface TrackedQr {
  /** Stays the same while the code is followed; a code that comes back after it was gone gets a new one. */
  id: number;
  /** The code's text. */
  text: string;
  /** Its smoothed corners, in the code's own orientation, in the frame's pixels: held where last seen while unseen. */
  corners: QrCorners;
  /** When it was last seen, in milliseconds. */
  lastSeen: number;
}

/** A tracked code, and the filters that smooth its corners. */
interface Track extends TrackedQr {
  filters: OneEuroFilter[];
}

/** Smooths corners with one filter per coordinate. */
const smooth = (filters: OneEuroFilter[], corners: QrCorners, now: number): QrCorners => {
  const [a, b, c, d] = corners.map(({ x, y }, i) => ({
    x: filters[2 * i].filter(x, now),
    y: filters[2 * i + 1].filter(y, now),
  }));
  return [a, b, c, d];
};

/**
 * Follows codes between scans: each detection goes to the nearest unclaimed code with the same text, else it is new.
 * A code unseen for `holdMs` is gone; until then it keeps its last corners, so a hand passing in front doesn't lose it.
 * Codes come out in the order they first appeared.
 */
export class QrTracker {
  private readonly holdMs: number;
  private tracks: Track[] = [];
  private nextId = 1;

  /** @param holdMs how long a code may go unseen before it is gone */
  constructor(holdMs: number) {
    this.holdMs = holdMs;
  }

  /**
   * Takes one scan's detections.
   * @param now when the frame was scanned, in milliseconds
   * @returns the codes followed now, oldest first
   */
  update(detections: QrDetection[], now: number): TrackedQr[] {
    const unclaimed = new Set(this.tracks);
    for (const { text, corners } of detections) {
      const centre = centreOf(corners);
      const distance = (track: Track) => {
        const at = centreOf(track.corners);
        return Math.hypot(at.x - centre.x, at.y - centre.y);
      };
      const track = [...unclaimed]
        .filter((candidate) => candidate.text === text)
        .reduce<Track | undefined>(
          (best, candidate) => (best && distance(best) <= distance(candidate) ? best : candidate),
          undefined,
        );
      if (track) {
        unclaimed.delete(track);
        Object.assign(track, { corners: smooth(track.filters, corners, now), lastSeen: now });
      } else {
        const filters = Array.from({ length: 8 }, () => new OneEuroFilter());
        this.tracks.push({ id: this.nextId++, text, corners: smooth(filters, corners, now), lastSeen: now, filters });
      }
    }
    this.tracks = this.tracks.filter(({ lastSeen }) => now - lastSeen <= this.holdMs);
    return this.tracks.map(({ id, text, corners, lastSeen }) => ({ id, text, corners, lastSeen }));
  }
}
