import type { KeyPointName, KeyPoints, Point, VisionFrame, VisionPerson } from "./VisionTypes";

/** One Euro filter settings: below `MIN_CUTOFF_HZ` jitter is smoothed hard; faster motion is followed via `BETA`. */
const MIN_CUTOFF_HZ = 1;
/** How much speed (pixels per second) raises the cutoff, so fast moves aren't lagged. */
const BETA = 0.01;
/** The cutoff for smoothing the speed itself. */
const DERIVATIVE_CUTOFF_HZ = 1;

/** The furthest a person's centre may move between frames, as a fraction of the frame width, and still match. */
export const MAX_MATCH_DISTANCE = 0.25;

/**
 * How long a person may go unseen, in milliseconds, before a returning one counts as someone new. It counts only once
 * they are missed from a frame: on a machine whose model takes longer than this over a frame, the person still there
 * is still matched.
 */
const TRACK_TIMEOUT_MS = 500;

/**
 * The furthest a gap fill may move the frame before's mask, as a fraction of the frame width. Anything further is
 * taken as a bad measurement, and that frame goes unfilled, so a copy of the player can't appear away from them.
 */
const MAX_FILL_SHIFT = 0.05;

/** The smoothing factor for a low-pass filter at the given cutoff, over the given interval. */
const alpha = (cutoffHz: number, seconds: number): number => {
  const tau = 1 / (2 * Math.PI * cutoffHz);
  return 1 / (1 + tau / seconds);
};

/**
 * Smooths one coordinate with the One Euro filter (Casiez et al., 2012): steady when still, responsive when moving.
 */
export class OneEuroFilter {
  private value: number | undefined;
  private speed = 0;
  private time = 0;

  /**
   * Filters a new sample.
   * @param value the raw coordinate
   * @param timestamp when it was sampled, in milliseconds
   * @returns the smoothed coordinate
   */
  filter(value: number, timestamp: number): number {
    if (this.value === undefined) {
      [this.value, this.time] = [value, timestamp];
      return value;
    }
    const seconds = (timestamp - this.time) / 1000;
    if (seconds <= 0) return this.value;

    const rawSpeed = (value - this.value) / seconds;
    this.speed += alpha(DERIVATIVE_CUTOFF_HZ, seconds) * (rawSpeed - this.speed);
    const cutoff = MIN_CUTOFF_HZ + BETA * Math.abs(this.speed);
    this.value += alpha(cutoff, seconds) * (value - this.value);
    this.time = timestamp;
    return this.value;
  }
}

/** How long someone the model loses is still shown where they were, then how long they take to fade out. */
export interface HoldTimes {
  /** Milliseconds shown as they were. */
  holdMs: number;
  /** Milliseconds fading out after that. */
  fadeMs: number;
}

/** A person seen in earlier frames. */
interface Track {
  id: number;
  centre: Point;
  lastSeen: number;
  /** The person as last seen, to show while the model has lost them. */
  last: VisionPerson;
  /** Their key points as the model last placed them, before smoothing, to measure how far they move. */
  detected: KeyPoints;
  /** An x and y filter per key point, reset whenever the point goes missing. */
  filters: Partial<Record<KeyPointName, [OneEuroFilter, OneEuroFilter]>>;
}

/** The centre of a person's silhouette, or null if it is empty. */
export const centreOf = ({ mask }: VisionPerson, width: number): Point | null => {
  let x = 0;
  let y = 0;
  let count = 0;
  for (let i = 0; i < mask.length; i++) {
    if (mask[i] !== 1) continue;
    const column = i % width;
    x += column;
    y += (i - column) / width;
    count++;
  }
  return count === 0 ? null : { x: x / count, y: y / count };
};

/**
 * A mask with the frame before's mask laid over it, moved by the given offset in pixels, so a part the model missed
 * for one frame is still there. Only the frame before is used, so a part that is really gone is gone a frame later.
 */
export const fillFromPrevious = (mask: Uint8Array, previous: Uint8Array, width: number, offset: Point): Uint8Array => {
  const filled = mask.slice();
  const height = mask.length / width;
  for (let y = Math.max(0, offset.y); y < Math.min(height, height + offset.y); y++) {
    for (let x = Math.max(0, offset.x); x < Math.min(width, width + offset.x); x++) {
      if (previous[(y - offset.y) * width + x - offset.x] === 1) filled[y * width + x] = 1;
    }
  }
  return filled;
};

/** The middle value, or the mean of the middle two. */
const median = (values: number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return Number.isInteger(middle) ? (sorted[middle - 1] + sorted[middle]) / 2 : sorted[Math.floor(middle)];
};

/**
 * How far, in whole pixels, a person moved since the frame before: the median move of the key points placed in both
 * frames, or else of their silhouette's centre. Key points come first because the centre jumps when the model misses
 * a part, which is when a fill is needed. The median, because one stray pixel can throw several points at once (a
 * model's head points all come from one part's extent).
 */
const movement = (now: KeyPoints, before: KeyPoints, centre: Point, centreBefore: Point): Point => {
  const moves = (Object.keys(now) as KeyPointName[]).flatMap((name) => {
    const [a, b] = [before[name], now[name]];
    return a && b ? [{ x: b.x - a.x, y: b.y - a.y }] : [];
  });
  const move =
    moves.length > 0
      ? { x: median(moves.map(({ x }) => x)), y: median(moves.map(({ y }) => y)) }
      : { x: centre.x - centreBefore.x, y: centre.y - centreBefore.y };
  return { x: Math.round(move.x), y: Math.round(move.y) };
};

/** The squared distance between two points. */
const distanceSquared = (a: Point, b: Point): number => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;

/** Left and right key points a model may swap between frames (BodyPix does from behind: camera session 1, F5). */
const SIDE_PAIRS = [["leftHand", "rightHand"]] as const;

/** The total distance between the pairs of points that are both placed, and how many pairs that is. */
const pairedDistance = (pairs: [Point | null, Point | null][]): { total: number; count: number } =>
  pairs.reduce(
    ({ total, count }, [a, b]) =>
      a && b ? { total: total + Math.sqrt(distanceSquared(a, b)), count: count + 1 } : { total, count },
    { total: 0, count: 0 },
  );

/**
 * Key points with each left and right pair swapped back if the model swapped them: if, compared on the same number of
 * points, swapping puts them nearer where they were the frame before.
 */
export const keepSides = (now: KeyPoints, before: KeyPoints): KeyPoints => {
  const kept = { ...now };
  for (const [left, right] of SIDE_PAIRS) {
    const straight = pairedDistance([
      [now[left], before[left]],
      [now[right], before[right]],
    ]);
    const swapped = pairedDistance([
      [now[left], before[right]],
      [now[right], before[left]],
    ]);
    if (swapped.count > 0 && swapped.count === straight.count && swapped.total < straight.total) {
      [kept[left], kept[right]] = [now[right], now[left]];
    }
  }
  return kept;
};

/**
 * Follows people from frame to frame: each keeps their id while they stay in view, and their key points are smoothed.
 *
 * People are matched to the previous frame's greedily, nearest first, by the centres of their silhouettes.
 *
 * Someone the model loses for a moment (a track with nobody matched to it) is held: their last silhouette is shown
 * for a while, then fades. Someone who moved is matched where they now are, so holding never leaves a trail.
 */
export class PersonTracker {
  private tracks: Track[] = [];
  private nextId = 0;
  /** The time of the frame before, whose people are kept to match however long the model took since. */
  private previous = -Infinity;
  private readonly hold: HoldTimes;
  private readonly fillGaps: boolean;

  /**
   * @param hold how long to keep showing someone the model loses; nobody is held by default
   * @param fillGaps whether to fill parts the model missed from the frame before (see {@link fillFromPrevious})
   */
  constructor(hold: HoldTimes = { holdMs: 0, fadeMs: 0 }, fillGaps = false) {
    this.hold = hold;
    this.fillGaps = fillGaps;
  }

  /**
   * The frame with each person's id made stable and their key points smoothed, and anyone held added.
   * @param noFill the ids of tracks not worth filling, as nobody plays with them (eg. spectators)
   */
  update(detected: VisionFrame, noFill: ReadonlySet<number> = new Set()): VisionFrame {
    const { width, timestamp } = detected;
    const timeout = Math.max(TRACK_TIMEOUT_MS, this.hold.holdMs + this.hold.fadeMs);
    this.tracks = this.tracks.filter(
      (track) => timestamp - track.lastSeen <= timeout || track.lastSeen === this.previous,
    );
    this.previous = timestamp;
    // A person with no pixels (BodyPix reports some) can't be followed, and would become a new player each frame
    const found = detected.people.map((person) => ({ person, centre: centreOf(person, width) }));
    const frame = { ...detected, people: found.flatMap(({ person, centre }) => (centre ? [person] : [])) };
    const centres = found.flatMap(({ centre }) => (centre ? [centre] : []));
    const owners = this.match(centres, width);
    const seen = new Set<Track>();

    const people = frame.people.map((raw, index) => {
      let track = owners.get(index);
      const person = track ? { ...raw, keyPoints: keepSides(raw.keyPoints, track.last.keyPoints) } : raw;
      if (!track) {
        const { keyPoints: detected } = person;
        track = { id: this.nextId++, centre: { x: 0, y: 0 }, lastSeen: timestamp, last: person, detected, filters: {} };
        this.tracks.push(track);
      }
      const filled =
        this.fillGaps && owners.has(index) && !noFill.has(track.id)
          ? this.fill(person, track, centres[index], width)
          : undefined;
      track.centre = centres[index];
      track.lastSeen = timestamp;
      const keyPoints = this.smooth(track, person.keyPoints, timestamp);
      track.last = { ...person, id: track.id, keyPoints, ...(filled && { filled }) };
      track.detected = person.keyPoints;
      seen.add(track);
      return track.last;
    });
    return { ...frame, people: [...people, ...this.held(seen, timestamp)] };
  }

  /** The person's mask filled from their track's last one, moved as far as they have; nothing if that's too far. */
  private fill(person: VisionPerson, track: Track, centre: Point, width: number): Uint8Array | undefined {
    const moved = movement(person.keyPoints, track.detected, centre, track.centre);
    const reach = MAX_FILL_SHIFT * width;
    if (Math.abs(moved.x) > reach || Math.abs(moved.y) > reach) return undefined;
    return fillFromPrevious(person.mask, track.last.mask, width, moved);
  }

  /** The people lost this frame who are still held, drawn as they were last seen, fading once the hold is over. */
  private held(seen: Set<Track>, timestamp: number): VisionPerson[] {
    const { holdMs, fadeMs } = this.hold;
    return this.tracks.flatMap((track) => {
      if (seen.has(track)) return [];
      const age = timestamp - track.lastSeen;
      const opacity = age <= holdMs ? 1 : fadeMs > 0 ? 1 - (age - holdMs) / fadeMs : 0;
      return opacity > 0 ? [{ ...track.last, held: { opacity } }] : [];
    });
  }

  /** Pairs people with existing tracks, nearest first, within reach; returns the track for each matched person. */
  private match(centres: Point[], width: number): Map<number, Track> {
    const reach = (MAX_MATCH_DISTANCE * width) ** 2;
    const pairs: [person: number, track: Track, distance: number][] = [];
    centres.forEach((centre, person) => {
      for (const track of this.tracks) {
        const distance = distanceSquared(centre, track.centre);
        if (distance <= reach) pairs.push([person, track, distance]);
      }
    });
    pairs.sort((a, b) => a[2] - b[2]);

    const owners = new Map<number, Track>();
    const taken = new Set<Track>();
    for (const [person, track] of pairs) {
      if (owners.has(person) || taken.has(track)) continue;
      owners.set(person, track);
      taken.add(track);
    }
    return owners;
  }

  /** Smooths each placed key point with the track's filters; a point that went missing starts afresh. */
  private smooth(track: Track, keyPoints: KeyPoints, timestamp: number): KeyPoints {
    const smoothed = { ...keyPoints };
    for (const name of Object.keys(keyPoints) as KeyPointName[]) {
      const point = keyPoints[name];
      if (!point) {
        delete track.filters[name];
        continue;
      }
      const [fx, fy] = (track.filters[name] ??= [new OneEuroFilter(), new OneEuroFilter()]);
      smoothed[name] = { x: fx.filter(point.x, timestamp), y: fy.filter(point.y, timestamp) };
    }
    return smoothed;
  }
}
