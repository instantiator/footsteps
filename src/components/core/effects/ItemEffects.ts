import type {
  GameEffectPosition,
  GameHighlightEffect,
  GameHighlightStep,
  GameItemFallEffect,
  GameItemMoveEffect,
  GameItemSlideEffect,
  GameItemSpinAwayEffect,
  GameQuakeEffect,
  Resolved,
} from "../../../entities/data/scenes/GameEffectData";
import { isDefined } from "../../../util/ObjectUtils";
import { easingFunction } from "./EasingProbe";
import { SCENE_FRAME_CLASS, centreOnScreen, sceneDistance, sceneRect, type ScreenPoint } from "./EffectTargets";
import { offscreenDistance, spinAwayKeyframes, spinAwayPath } from "./SpinAway";

/** How far an item is shaken at some point in a quake, as a % of the scene. */
export interface QuakeStep extends ScreenPoint {
  /** How far through the quake this is (0–1). */
  offset: number;
}

/** What {@link quakeSteps} works from. */
interface QuakeShape {
  dx: number;
  dy: number;
  /** How many times to shake there and back. */
  cycles: number;
  /** How much of `dx` and `dy` apply at each point through the quake (0–1). */
  strength: (progress: number) => number;
  /** A random number from 0 to 1. */
  random?: () => number;
}

/** A shake's size each way, as a fraction of its full size, so they don't all look alike. */
const shakeSize = (random: () => number): number => (0.6 + 0.4 * random()) * (random() < 0.5 ? -1 : 1);

/**
 * The steps of a quake: each cycle goes one way, then the other, then back to the middle.
 * @returns steps from rest to rest
 */
export const quakeSteps = ({ dx, dy, cycles, strength, random = Math.random }: QuakeShape): QuakeStep[] => {
  const steps: QuakeStep[] = [{ offset: 0, x: 0, y: 0 }];
  for (let cycle = 0; cycle < cycles; cycle++) {
    const [sizeX, sizeY] = [shakeSize(random), shakeSize(random)];
    const out = (cycle + 0.25) / cycles;
    const back = (cycle + 0.75) / cycles;
    steps.push(
      { offset: out, x: dx * sizeX * strength(out), y: dy * sizeY * strength(out) },
      { offset: back, x: -dx * sizeX * strength(back), y: -dy * sizeY * strength(back) },
      { offset: (cycle + 1) / cycles, x: 0, y: 0 },
    );
  }
  return steps;
};

/** The size of an item and of the scene it is in, each with its position. */
type Bounds = Pick<DOMRect, "left" | "top" | "right" | "bottom" | "width" | "height">;

/**
 * How much to enlarge an item while it shakes, so a full-size item doesn't show a gap at the scene's edge.
 * @param dx how far it shakes horizontally, as a % of the scene's width
 * @param dy how far it shakes vertically, as a % of the scene's height
 * @returns 1 for an item that doesn't reach every edge of the scene
 */
export const coverScale = (item: Bounds, scene: Bounds, dx: number, dy: number): number => {
  const reachesEdges =
    item.left <= scene.left + 1 &&
    item.top <= scene.top + 1 &&
    item.right >= scene.right - 1 &&
    item.bottom >= scene.bottom - 1;
  if (!reachesEdges || item.width <= 0 || item.height <= 0) return 1;
  const needX = (2 * (Math.abs(dx) / 100) * scene.width) / item.width;
  const needY = (2 * (Math.abs(dy) / 100) * scene.height) / item.height;
  return 1 + Math.max(needX, needY);
};

/** How far to move an item to take it off the bottom of the scene, as a % of its height. */
export const fallDistance = (itemTop: number, scene: Pick<Bounds, "bottom" | "height">): number =>
  scene.height > 0 ? ((scene.bottom - itemTop) / scene.height) * 100 : 100;

/** Where a position puts an element's centre on screen. */
const positionOnScreen = (
  position: GameEffectPosition,
  scene: Pick<Bounds, "left" | "top" | "width" | "height">,
  now: ScreenPoint,
  centreOf: (selector: string) => ScreenPoint | undefined,
): ScreenPoint => {
  const percent = (amount: { left: number; top: number }) => ({
    x: (amount.left / 100) * scene.width,
    y: (amount.top / 100) * scene.height,
  });
  if ("by" in position) {
    const { x, y } = percent(position.by);
    return { x: now.x + x, y: now.y + y };
  }
  const { x, y } = percent(position);
  const from = "from" in position ? (centreOf(position.from) ?? now) : { x: scene.left, y: scene.top };
  return { x: from.x + x, y: from.y + y };
};

/** What {@link moveOffsets} needs to know about an element. */
interface MoveMeasures {
  /** Its centre on screen as it appears now, part way through any earlier move. */
  visual: ScreenPoint;
  /** Its centre on screen with no move applied. */
  layout: ScreenPoint;
  /** The scene's bounds on screen. */
  scene: Pick<Bounds, "left" | "top" | "width" | "height">;
  /** The centre on screen of another element, if it is there. */
  centreOf: (selector: string) => ScreenPoint | undefined;
}

/**
 * Where a move begins and ends, as distances from where the element's template puts it, as a % of the scene.
 * @returns the start and end
 */
export const moveOffsets = (
  start: GameEffectPosition | undefined,
  end: GameEffectPosition,
  { visual, layout, scene, centreOf }: MoveMeasures,
): [ScreenPoint, ScreenPoint] => {
  const offset = (position: GameEffectPosition | undefined): ScreenPoint => {
    const { x, y } = position === undefined ? visual : positionOnScreen(position, scene, visual, centreOf);
    return { x: ((x - layout.x) / scene.width) * 100, y: ((y - layout.y) / scene.height) * 100 };
  };
  return [offset(start), offset(end)];
};

/** The floor depth attribute an item slide moves. */
const FLOOR_Y = "data-floor-y";

/**
 * Where each floor item an element holds (the element first, if it is one) is at some point through a slide: the
 * element goes steadily from where it is to `to`, and the others keep their distance from it.
 * @param starts each item's `data-floor-y` as the slide starts
 * @param progress how far through the slide (0–1)
 */
export const slidDepths = (starts: number[], to: number, progress: number): number[] => {
  const by = (to - starts[0]) * Math.min(Math.max(progress, 0), 1);
  return starts.map((start) => start + by);
};

/** The CSS property each of a highlight's styles sets. */
const HIGHLIGHT_STYLES = { filter: "filter", shadow: "boxShadow", outline: "outline" } as const;

/** The length of a step that doesn't give one. */
const DEFAULT_STEP_MS = 1000;

/** The shortest a highlight's step may be in safe mode, so its styles change at most 3 times a second. */
export const SAFE_STEP_MS = 333;

/** A highlight's sequence with every step stretched to at least {@link SAFE_STEP_MS}. */
export const safeSequence = (sequence: GameHighlightStep[]): GameHighlightStep[] =>
  sequence.map((step) => ({ ...step, durationMs: Math.max(step.durationMs ?? DEFAULT_STEP_MS, SAFE_STEP_MS) }));

/** The length of a highlight's sequence. */
const sequenceLength = (sequence: GameHighlightStep[]): number =>
  sequence.reduce((total, { durationMs = DEFAULT_STEP_MS }) => total + durationMs, 0);

/**
 * The keyframes of a highlight. A step with an easing builds from the step before, or from the element's own styles.
 * One without applies at full strength throughout.
 * @param own the element's own value for each CSS property the sequence sets
 */
export const highlightKeyframes = (sequence: GameHighlightStep[], own: Record<string, string>): Keyframe[] => {
  const total = sequenceLength(sequence);
  const stylesOf = (step: GameHighlightStep) => {
    const styles = { ...own };
    for (const [style, property] of Object.entries(HIGHLIGHT_STYLES)) {
      const value = step[style as keyof typeof HIGHLIGHT_STYLES];
      if (value !== undefined) styles[property] = value;
    }
    return styles;
  };
  let elapsed = 0;
  let before = own;
  const keyframes: Keyframe[] = sequence.map((step) => {
    const styles = stylesOf(step);
    const offset = elapsed / total;
    elapsed += step.durationMs ?? DEFAULT_STEP_MS;
    const keyframe =
      step.easing === undefined
        ? { ...styles, offset, easing: "step-end" }
        : { ...before, offset, easing: step.easing };
    before = styles;
    return keyframe;
  });
  return [...keyframes, { ...before, offset: 1 }];
};

/** The CSS properties a highlight's sequence sets. */
const highlightProperties = (sequence: GameHighlightStep[]): string[] =>
  Object.entries(HIGHLIGHT_STYLES)
    .filter(([style]) => sequence.some((step) => step[style as keyof typeof HIGHLIGHT_STYLES] !== undefined))
    .map(([, property]) => property);

/** The duration of one play of an effect, and how many times it plays. */
const timing = (durationMs: number | "indefinite", cycleMs: number): Pick<EffectTiming, "duration" | "iterations"> =>
  durationMs === "indefinite" ? { duration: cycleMs, iterations: Infinity } : { duration: durationMs };

/** What a quake's motion is worked out from: makes the steps of it, differently each time. */
const quakeMotion = ({ dx = 0, dy = 0, durationMs = 1000, cycleMs = 100, easing }: Resolved<GameQuakeEffect>) => {
  const indefinite = durationMs === "indefinite";
  const cycles = indefinite || cycleMs <= 0 ? 1 : Math.max(1, Math.round(durationMs / cycleMs));
  const eased = !indefinite && easing !== undefined ? easingFunction(easing) : undefined;
  const strength = (progress: number) => (eased === undefined ? 1 : Math.max(0, 1 - eased(progress)));
  return () => quakeSteps({ dx, dy, cycles, strength });
};

/** A CSS property's name as a stylesheet writes it. */
const cssName = (property: string): string => property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

/** How much to enlarge an element while it shakes. A player's canvas fills the scene, but the player doesn't. */
const quakeScale = (element: Element, dx: number, dy: number): number =>
  element.classList.contains("player") ? 1 : coverScale(element.getBoundingClientRect(), sceneRect(element), dx, dy);

/** What effects need to know about the rule that started them. */
export interface EffectRun {
  /** Called as the effect finishes on each element. */
  onEnd: (element: Element) => void;
  /** Called as the effect is cut short on an element, by `stop` or by starting it again; that isn't finishing. */
  onCancel?: (element: Element) => void;
  /** Whether players prefer reduced motion. */
  reducedMotion: boolean;
  /** Whether flashing must be kept gentle: players prefer reduced motion, or have set the photosensitivity flag. */
  safeMotion: boolean;
  /** Looks for the element a position is measured from, in the scene whose rule started the effect. */
  find: (selector: string) => Element | undefined;
}

/** An animation, as effects use it. */
type EffectAnimation = Pick<Animation, "onfinish" | "cancel" | "persist" | "finish">;

/** How long an effect with a lasting end takes. */
type LastingTiming = Pick<Resolved<GameItemFallEffect>, "durationMs" | "cycleMs" | "easing"> & {
  /** How it combines with other effects: `add` unless it needs to set a value outright, eg. an opacity. */
  composite?: CompositeOperation;
};

/** An effect on an element. */
export interface EffectOn {
  /** The element. */
  element: Element;
  /** The effect's name. */
  name: string;
}

/**
 * Plays effects on elements with the Web Animations API, which isn't kept in the `style` attribute that template
 * re-renders rewrite. An effect's own properties (`translate`, `scale`) apply before any `transform` of the element,
 * and add to any other effect's, so its template's positioning and other effects all still apply.
 *
 * Each element runs one of each effect: firing one again restarts it. An effect's animations go with its element, and a
 * scene's template is rebuilt as it closes or resets, which is what ends them. So they aren't cancelled as a scene
 * closes, as that would snap an item back into view during the scene's fade.
 */
export class ItemEffects {
  private readonly running = new WeakMap<Element, Map<string, EffectAnimation>>();
  /** What to tell each animation's rule if it is cut short. */
  private readonly cancelled = new WeakMap<EffectAnimation, () => void>();
  /** How far each element is being shaken vertically, as a % of the scene's height, while it is. */
  private readonly shaking = new WeakMap<Element, number>();

  /** Shakes the elements. A dialog's frames always share one motion, to keep their layers lined up. */
  quake(effect: Resolved<GameQuakeEffect>, elements: Element[], run: EffectRun): void {
    if (run.reducedMotion) {
      elements.forEach(run.onEnd);
      return;
    }
    const { dx = 0, dy = 0, consistentMotion = true, durationMs = 1000, cycleMs = 100 } = effect;
    const motion = quakeMotion(effect);
    const shared = motion();
    for (const element of elements) {
      const sharesMotion = consistentMotion || element.classList.contains(SCENE_FRAME_CLASS);
      const scale = quakeScale(element, dx, dy);
      const keyframes = (sharesMotion ? shared : motion()).map(({ offset, x, y }) => ({
        offset,
        translate: sceneDistance(element, { x, y }),
        ...(scale !== 1 && { scale: String(scale) }),
      }));
      this.shaking.set(element, Math.abs(dy));
      this.play({ element, name: "quake" }, keyframes, timing(durationMs, cycleMs), run);
    }
  }

  /** Plays a series of styles on the elements, after which they return to their own. */
  highlight(effect: Resolved<GameHighlightEffect>, elements: Element[], run: EffectRun): void {
    const { durationMs } = effect;
    const sequence = run.safeMotion ? safeSequence(effect.sequence) : effect.sequence;
    const total = sequenceLength(sequence);
    if (total <= 0) {
      elements.forEach(run.onEnd);
      return;
    }
    const iterations = durationMs === "indefinite" ? Infinity : durationMs === undefined ? 1 : durationMs / total;
    const properties = highlightProperties(sequence);
    for (const element of elements) {
      this.cancel(element, "highlight"); // so its own styles aren't read part way through
      const computed = getComputedStyle(element);
      const own = Object.fromEntries(
        properties.map((property) => [property, computed.getPropertyValue(cssName(property))]),
      );
      const options = { duration: total, iterations, composite: "replace" as const };
      this.play({ element, name: "highlight" }, highlightKeyframes(sequence, own), options, run);
    }
  }

  /** Ends effects on the elements, which return to where their templates put them. */
  stop(elements: Element[], name: string | undefined): void {
    for (const element of elements) {
      const names = name === undefined ? Array.from(this.running.get(element)?.keys() ?? []) : [name];
      names.forEach((running) => this.cancel(element, running));
    }
  }

  /** Drops the elements off the bottom of the scene. */
  fall(effect: Resolved<GameItemFallEffect>, elements: Element[], run: EffectRun): void {
    for (const element of elements) {
      this.cancel(element, "item-fall");
      // A shake may have it part way up as it is measured, which mustn't leave it short of the edge once that ends
      const shake = this.running.get(element)?.has("quake") === true ? (this.shaking.get(element) ?? 0) : 0;
      const distance = fallDistance(element.getBoundingClientRect().top, sceneRect(element)) + shake;
      const keyframes = [
        { translate: sceneDistance(element, { x: 0, y: 0 }) },
        { translate: sceneDistance(element, { x: 0, y: distance }) },
      ];
      this.playToEnd({ element, name: "item-fall" }, keyframes, effect, run);
    }
  }

  /** Moves the elements. */
  move(effect: Resolved<GameItemMoveEffect>, elements: Element[], run: EffectRun): void {
    const centreOf = (selector: string) => {
      const other = run.find(selector);
      return other === undefined ? undefined : centreOnScreen(other);
    };
    for (const element of elements) {
      const visual = centreOnScreen(element);
      this.cancel(element, "item-move");
      const measures = { visual, layout: centreOnScreen(element), scene: sceneRect(element), centreOf };
      const keyframes = moveOffsets(effect.start, effect.end, measures).map((offset) => ({
        translate: sceneDistance(element, offset),
      }));
      this.playToEnd({ element, name: "item-move" }, keyframes, effect, run);
    }
  }

  /**
   * Slides the elements along the floor, rewriting their floor items' depths each frame, which floor placement draws.
   * It runs on its own clock, not the Web Animations API, as that can't change attributes. A slide ends if its element
   * leaves the page, which is how a spawned copy usually goes, with nothing more to tell its rule.
   */
  slide(effect: Resolved<GameItemSlideEffect>, elements: Element[], run: EffectRun): void {
    const durationMs = typeof effect.durationMs === "number" ? effect.durationMs : 1000;
    for (const element of elements) {
      this.cancel(element, "item-slide");
      const items = [element, ...element.querySelectorAll(`[${FLOOR_Y}]`)].filter((item) => item.hasAttribute(FLOOR_Y));
      const starts = items.map((item) => Number(item.getAttribute(FLOOR_Y)));
      if (items.length === 0 || starts.some((start) => !Number.isFinite(start))) {
        console.warn(`item-slide: #${element.id} has no data-floor-y to slide`);
        run.onEnd(element);
        continue;
      }
      const begin = performance.now();
      let frame = 0;
      const place = (progress: number) =>
        slidDepths(starts, effect.to, progress).forEach((y, index) => items[index].setAttribute(FLOOR_Y, String(y)));
      const animation: EffectAnimation = {
        onfinish: null,
        persist: () => undefined,
        cancel: () => cancelAnimationFrame(frame),
        finish: () => {
          cancelAnimationFrame(frame);
          place(1);
          run.onEnd(element);
        },
      };
      const step = () => {
        if (!element.isConnected) return;
        const progress = durationMs > 0 ? (performance.now() - begin) / durationMs : 1;
        if (progress >= 1) animation.finish();
        else {
          place(progress);
          frame = requestAnimationFrame(step);
        }
      };
      this.track({ element, name: "item-slide" }, animation, run);
      step();
    }
  }

  /**
   * Knocks the elements off the scene, turning as they go, about the origin their placement gives them (their centre,
   * unless floor placement anchors them). They fade with `filter`, as it adds to any filter they have, where `opacity`
   * would replace their own.
   */
  spinAway(effect: Resolved<GameItemSpinAwayEffect>, elements: Element[], run: EffectRun): void {
    const { zoom = 1, opacity = 1, easing = "ease-out" } = effect;
    for (const element of elements) {
      this.cancel(element, "item-spin-away");
      const scene = sceneRect(element);
      const { x, y } = centreOnScreen(element);
      const { width, height } = element.getBoundingClientRect();
      const { degrees, turn } = spinAwayPath(effect);
      const reach = (Math.hypot(width, height) / 2) * Math.max(zoom, 1);
      const distance = offscreenDistance({ x: x - scene.left, y: y - scene.top }, reach, degrees, scene);
      const [from, to] = spinAwayKeyframes(degrees, turn, distance, zoom);
      const keyframes = [
        { ...from, filter: "opacity(1)" },
        { ...to, filter: `opacity(${opacity})` },
      ];
      this.playToEnd({ element, name: "item-spin-away" }, keyframes, { ...effect, easing }, run);
    }
  }

  /**
   * Plays an effect with a lasting end, where it stays. If indefinite, it starts again instead; for players who prefer
   * reduced motion, it goes straight to its end.
   */
  playToEnd(
    on: EffectOn,
    keyframes: Keyframe[],
    { durationMs = 1000, cycleMs = 1000, easing = "linear", composite = "add" }: LastingTiming,
    run: EffectRun,
  ): void {
    const lasting = run.reducedMotion || durationMs !== "indefinite";
    const options: KeyframeAnimationOptions = {
      composite,
      ...(run.reducedMotion ? { duration: 0 } : { ...timing(durationMs, cycleMs), easing }),
    };
    // A later effect finishing would otherwise let the browser drop this one, snapping the element back
    const animation = this.play(on, keyframes, lasting ? { ...options, fill: "forwards" } : options, run);
    if (lasting) animation.persist();
  }

  /** Plays an effect once, with no lasting end. */
  playOnce(on: EffectOn, keyframes: Keyframe[], options: KeyframeAnimationOptions, run: EffectRun): void {
    this.play(on, keyframes, { composite: "replace", ...options }, run);
  }

  /** Takes every effect on an element to its end, as far as it goes. */
  finish(element: Element): void {
    for (const animation of this.running.get(element)?.values() ?? []) animation.finish();
  }

  /** Whether an element is running any effect. */
  isRunning(element: Element): boolean {
    return (this.running.get(element)?.size ?? 0) > 0;
  }

  /** Starts an effect on an element, in place of any it is already running of the same name. */
  private play(
    { element, name }: EffectOn,
    keyframes: Keyframe[],
    options: KeyframeAnimationOptions,
    run: EffectRun,
  ): EffectAnimation {
    const animation = element.animate(keyframes, { composite: "add", ...options });
    animation.onfinish = () => run.onEnd(element);
    this.track({ element, name }, animation, run);
    return animation;
  }

  /** Keeps an element's effect, so it can be stopped, finished or replaced, in place of any of the same name. */
  private track({ element, name }: EffectOn, animation: EffectAnimation, run: EffectRun): void {
    this.cancel(element, name);
    if (isDefined(run.onCancel)) this.cancelled.set(animation, () => run.onCancel?.(element));
    const effects = this.running.get(element) ?? new Map<string, EffectAnimation>();
    effects.set(name, animation);
    this.running.set(element, effects);
  }

  /** Ends an effect on an element, if it is running one. That doesn't count as it finishing. */
  cancel(element: Element, name: string): void {
    const effects = this.running.get(element);
    const animation = effects?.get(name);
    if (animation === undefined) return;
    animation.onfinish = null;
    animation.cancel();
    effects?.delete(name);
    this.cancelled.get(animation)?.();
  }
}
