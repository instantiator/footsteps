import type { GameQrTrigger } from "../../../entities/data/scenes/GameQrData";
import type { Point } from "../../../vision/VisionTypes";
import {
  distanceToQuad,
  matchesCode,
  maxCornerShift,
  quadRectOverlap,
  type Edges,
} from "../../../vision/qr/QrGeometry";
import type { QrCorners } from "../../../vision/qr/QrWorkerProtocol";
import type { SceneQr } from "../layout/QrScanning";

/** An element a rule watches, by a key that stays the same while it does, and where it is in % of the scene box. */
export interface QrElement {
  /** Stays the same while the element does. */
  key: string;
  /** Its `id`, for the rule's `event`. */
  id: string;
  /** Where it is, in % of the scene box. */
  rect: Edges;
}

/** A rule watching QR codes, with the elements its `target` matches now. */
export interface QrWatch {
  /** Identifies the rule and its scene's run, so a new run starts afresh. */
  rule: string;
  /** What the rule watches for. */
  trigger: GameQrTrigger;
  /** For `obscure` and `near`: the elements. */
  elements: QrElement[];
}

/** A rule to fire, for a code, and the element it concerns, if any. */
export interface QrFiring {
  /** The rule, as its watch names it. */
  rule: string;
  /** The code that fired it. */
  code: SceneQr;
  /** The element, for `obscure` and `near`. */
  element?: QrElement;
}

/** How the scene box is shaped, and how still a still code must be. */
export interface QrMeasures {
  /** The scene box's height over its width, so distances can be measured in % of its width both ways. */
  aspect: number;
  /** How far a still code's corners may move, as a % of the scene's width. */
  stillWithin: number;
}

/** How long a gone code is remembered for `disappear` rules that wait, in milliseconds. */
const GONE_MEMORY_MS = 60_000;

/** A point in % of the scene's width both ways. */
const across = ({ x, y }: Point, aspect: number): Point => ({ x, y: y * aspect });

/** A code's corners in % of the scene's width both ways. */
const cornersAcross = (corners: QrCorners, aspect: number): QrCorners => {
  const [a, b, c, d] = corners.map((corner) => across(corner, aspect));
  return [a, b, c, d];
};

/** Whether a code covers enough of an element, or is near enough to it. */
const holds = (trigger: GameQrTrigger, code: SceneQr, rect: Edges, aspect: number): boolean => {
  if (trigger.qr === "obscure") {
    const covered = quadRectOverlap(code.corners, rect);
    return covered > 0 && covered >= (trigger.threshold ?? 0);
  }
  const centre = across({ x: (rect.left + rect.right) / 2, y: (rect.top + rect.bottom) / 2 }, aspect);
  return distanceToQuad(centre, cornersAcross(code.corners, aspect)) <= (trigger.within ?? 0);
};

/** One update's time and measures, and the condition keys that hold in it. */
interface Tick {
  now: number;
  measures: QrMeasures;
  live: Set<string>;
}

/** How long a condition has held, from where the code was when it began. */
interface Timing {
  since: number;
  from: QrCorners;
  fired: boolean;
}

/**
 * Works out which QR rules fire as codes come, go and move: each fires once per code (and element) as its condition
 * has held for `forMs`, and again only after it stops holding. `still` restarts the wait when the code moves.
 */
export class QrMonitor {
  private timings = new Map<string, Timing>();
  private present = new Map<number, SceneQr>();
  private gone = new Map<number, { code: SceneQr; at: number }>();
  private firedGone = new Set<string>();

  /**
   * Takes the codes after a scan.
   * @returns the rules to fire, in the order the watches were given
   */
  update(codes: SceneQr[], watches: QrWatch[], now: number, measures: QrMeasures): QrFiring[] {
    this.noteGone(codes, now);
    const tick: Tick = { now, measures, live: new Set() };
    const firings = watches.flatMap((watch) =>
      watch.trigger.qr === "disappear" ? this.disappeared(watch, now) : this.held(watch, codes, tick),
    );
    for (const key of this.timings.keys()) if (!tick.live.has(key)) this.timings.delete(key);
    return firings;
  }

  /** Remembers codes that have just gone, and forgets those that came back or were gone long ago. */
  private noteGone(codes: SceneQr[], now: number): void {
    const ids = new Set(codes.map(({ id }) => id));
    for (const [id, code] of this.present) if (!ids.has(id)) this.gone.set(id, { code, at: now });
    this.present = new Map(codes.map((code) => [code.id, code]));
    const texts = new Set(codes.map(({ text }) => text));
    for (const [id, { code, at }] of this.gone) {
      if (texts.has(code.text) || now - at > GONE_MEMORY_MS) this.gone.delete(id);
    }
  }

  /** `disappear` rules whose codes have been gone `forMs`. */
  private disappeared({ rule, trigger }: QrWatch, now: number): QrFiring[] {
    return [...this.gone.values()].flatMap(({ code, at }) => {
      const key = `${rule}#${code.id}`;
      if (!matchesCode(code.text, trigger.code) || this.firedGone.has(key) || now - at < (trigger.forMs ?? 0)) {
        return [];
      }
      this.firedGone.add(key);
      return [{ rule, code }];
    });
  }

  /** `appear`, `obscure` and `near` rules whose condition has held `forMs`. */
  private held(watch: QrWatch, codes: SceneQr[], tick: Tick): QrFiring[] {
    const { rule, trigger, elements } = watch;
    const targets = trigger.qr === "appear" ? [undefined] : elements;
    return codes
      .filter(({ text }) => matchesCode(text, trigger.code))
      .flatMap((code) =>
        targets.flatMap((target) => {
          if (target && !holds(trigger, code, target.rect, tick.measures.aspect)) return [];
          const key = `${rule}#${code.id}#${target?.key ?? ""}`;
          tick.live.add(key);
          return this.waited(key, trigger, code, tick) ? [{ rule, code, element: target }] : [];
        }),
      );
  }

  /** Whether a condition that holds now has held long enough to fire, and hasn't fired yet. */
  private waited(key: string, trigger: GameQrTrigger, code: SceneQr, { now, measures }: Tick): boolean {
    let timing = this.timings.get(key);
    const moved =
      timing &&
      trigger.still === true &&
      maxCornerShift(cornersAcross(timing.from, measures.aspect), cornersAcross(code.corners, measures.aspect)) >
        measures.stillWithin;
    if (!timing || moved) {
      timing = { since: now, from: code.corners, fired: false };
      this.timings.set(key, timing);
    }
    if (timing.fired || now - timing.since < (trigger.forMs ?? 0)) return false;
    timing.fired = true;
    return true;
  }
}
