import type { GameSpeechAction } from "../../../entities/data/scenes/GameVideoData";
import { sceneRoots } from "../logic/TemplateUtils";
import "./Caricature.css";

/** Marks a template element as a caricature: a figure made of parts, each a child with a `data-role`. */
export const CARICATURE_SELECTOR = "[data-caricature]";

/** The parts a caricature can have: the head-top bobs and the arms jerk as it speaks; the rest keep still. */
export const CARICATURE_ROLES = ["head-top", "head-bottom", "torso", "arm", "leg"] as const;

/** The edges of a part that another can attach to. */
const EDGES = ["top", "bottom", "left", "right"] as const;
type Edge = (typeof EDGES)[number];

/** Where a part attached at each edge turns about: where it meets its target, so arms pivot at the shoulder. */
const PIVOTS: Record<Edge | "root", string> = {
  top: "50% 100%",
  bottom: "50% 0%",
  left: "100% 0%",
  right: "0% 0%",
  root: "50% 50%",
};

/** Each arm's jerk period, by its place among the arms: unequal, so the arms sometimes move together and sometimes not. */
const JERK_MS = [700, 1100, 900, 1300];

/** One part of a caricature, as its template gives it, with its size in the drawing's own pixels. */
export interface CaricaturePart {
  /** Its `id`, if it has one, so others can attach to it by `#id`. */
  id?: string;
  /** Its `data-role`. */
  role: string;
  /** Its width in the drawing's pixels. */
  width: number;
  /** Its height in the drawing's pixels. */
  height: number;
  /** Its `data-attach`, `"<target> <edge>"`: missing on the one part the rest hang from. */
  attach?: string;
  /** Its `data-offset`, `"x y"` in the drawing's pixels. */
  offset?: string;
}

/** Where a part is drawn, in percent of the caricature's box, and how it turns. */
export interface PlacedPart {
  /** Its left edge, in percent of the caricature's width. */
  left: number;
  /** Its top edge, in percent of the caricature's height. */
  top: number;
  /** In percent of the caricature's width. */
  width: number;
  /** In percent of the caricature's height. */
  height: number;
  /** Its `transform-origin`: where it attaches. */
  pivot: string;
  /** 1 for parts on the left, -1 on the right, so jerks swing arms outwards on both sides. */
  side: 1 | -1;
}

/** A caricature laid out: its width over its height, and its parts, in the order given. */
export interface CaricatureLayout {
  /** The caricature's width over its height. */
  aspectRatio: number;
  /** Where each part goes, in the order the parts were given. */
  parts: PlacedPart[];
}

/** A part's box in the drawing's pixels. */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A part's `data-attach` read, or why it can't be. */
const parseAttach = (attach: string): { to: string; edge: Edge } | string => {
  const [to, edge, ...rest] = attach.trim().split(/\s+/);
  if (!to || rest.length > 0 || !EDGES.includes(edge as Edge))
    return `data-attach="${attach}" should be "<role or #id> <top|bottom|left|right>"`;
  return { to, edge: edge as Edge };
};

/** A part's `data-offset` read, or why it can't be. */
const parseOffset = (offset: string | undefined): { x: number; y: number } | string => {
  if (offset === undefined) return { x: 0, y: 0 };
  const values = offset.trim().split(/\s+/).map(Number);
  return values.length === 2 && values.every(Number.isFinite)
    ? { x: values[0], y: values[1] }
    : `data-offset="${offset}" should be two numbers, "x y"`;
};

/** The index of the part `to` names: `#id`, or a role only one part has; or why there isn't one. */
const targetOf = (parts: CaricaturePart[], to: string): number | string => {
  const matches = parts.flatMap((part, index) =>
    (to.startsWith("#") ? part.id === to.slice(1) : part.role === to) ? [index] : [],
  );
  if (matches.length === 1) return matches[0];
  return matches.length === 0
    ? `data-attach names "${to}", which no part is`
    : `data-attach names "${to}", which ${matches.length} parts are: give one an id and attach to "#id"`;
};

/** A part's box once its opposite edge meets the target's `edge`: centred on top and bottom, top-aligned on the sides. */
const attachTo = (target: Box, edge: Edge, { width, height }: CaricaturePart): Box => {
  const centred = target.x + (target.width - width) / 2;
  if (edge === "top") return { x: centred, y: target.y - height, width, height };
  if (edge === "bottom") return { x: centred, y: target.y + target.height, width, height };
  const x = edge === "left" ? target.x - width : target.x + target.width;
  return { x, y: target.y, width, height };
};

/**
 * Lays out a caricature's parts: the one without `data-attach` at the origin, and each of the others against the edge
 * of the part it attaches to, nudged by its offset.
 * @returns the layout, or why the parts can't be laid out
 */
export const layoutCaricature = (parts: CaricaturePart[]): CaricatureLayout | string => {
  const unknown = parts.find(({ role }) => !(CARICATURE_ROLES as readonly string[]).includes(role));
  if (unknown) return `data-role="${unknown.role}" should be one of ${CARICATURE_ROLES.join(", ")}`;
  const roots = parts.filter(({ attach }) => attach === undefined).length;
  if (roots !== 1) return `${roots} parts have no data-attach; exactly one should, for the others to hang from`;

  const boxes = new Map<number, Box>();
  const edges = new Map<number, Edge>();
  const place = (index: number, path: number[]): Box | string => {
    const done = boxes.get(index);
    if (done) return done;
    const part = parts[index];
    if (path.includes(index)) return `data-attach goes round in a circle at ${part.id ? `#${part.id}` : part.role}`;
    let box: Box = { x: 0, y: 0, width: part.width, height: part.height };
    if (part.attach !== undefined) {
      const attach = parseAttach(part.attach);
      const offset = parseOffset(part.offset);
      if (typeof attach === "string") return attach;
      if (typeof offset === "string") return offset;
      const target = targetOf(parts, attach.to);
      if (typeof target === "string") return target;
      const targetBox = place(target, [...path, index]);
      if (typeof targetBox === "string") return targetBox;
      const attached = attachTo(targetBox, attach.edge, part);
      box = { ...attached, x: attached.x + offset.x, y: attached.y + offset.y };
      edges.set(index, attach.edge);
    }
    boxes.set(index, box);
    return box;
  };
  const placed: Box[] = [];
  for (const index of parts.keys()) {
    const box = place(index, []);
    if (typeof box === "string") return box;
    placed.push(box);
  }

  const left = Math.min(...placed.map(({ x }) => x));
  const top = Math.min(...placed.map(({ y }) => y));
  const width = Math.max(...placed.map(({ x, width }) => x + width)) - left;
  const height = Math.max(...placed.map(({ y, height }) => y + height)) - top;
  if (!(width > 0 && height > 0)) return "its parts have no size";
  return {
    aspectRatio: width / height,
    parts: placed.map((box, index) => ({
      left: (100 * (box.x - left)) / width,
      top: (100 * (box.y - top)) / height,
      width: (100 * box.width) / width,
      height: (100 * box.height) / height,
      pivot: PIVOTS[edges.get(index) ?? "root"],
      side: edges.get(index) === "right" ? -1 : 1,
    })),
  };
};

/** A part's size in the drawing's pixels: an image's natural size once it has loaded, otherwise its laid-out size. */
const sizeOf = (element: HTMLElement): { width: number; height: number } | undefined => {
  const [width, height] =
    element instanceof HTMLImageElement
      ? [element.complete ? element.naturalWidth : 0, element.naturalHeight]
      : [element.offsetWidth, element.offsetHeight];
  return width > 0 && height > 0 ? { width, height } : undefined;
};

/** Caricatures already warned about, so a template that re-renders each frame warns once. */
const warned = new WeakSet<Element>();

/** Lays out one caricature, once all its parts have a size; warns, once, if its parts can't be laid out. */
const layOut = (caricature: HTMLElement): void => {
  const elements = [...caricature.querySelectorAll<HTMLElement>(":scope > [data-role]")];
  const sizes = elements.map(sizeOf);
  if (sizes.some((size) => size === undefined)) return;
  const layout = layoutCaricature(
    elements.map((element, index) => ({
      id: element.id || undefined,
      role: element.dataset.role ?? "",
      ...sizes[index]!,
      attach: element.dataset.attach,
      offset: element.dataset.offset,
    })),
  );
  if (typeof layout === "string") {
    if (!warned.has(caricature)) console.warn(`Caricature ${caricature.id ? `#${caricature.id}` : ""}: ${layout}`);
    warned.add(caricature);
    return;
  }
  caricature.style.aspectRatio = String(layout.aspectRatio);
  let arms = 0;
  elements.forEach((element, index) => {
    const part = layout.parts[index];
    const { style } = element;
    style.left = `${part.left}%`;
    style.top = `${part.top}%`;
    style.width = `${part.width}%`;
    style.height = `${part.height}%`;
    style.transformOrigin = part.pivot;
    style.setProperty("--caricature-side", String(part.side));
    if (element.dataset.role === "arm") style.setProperty("--caricature-jerk", `${JERK_MS[arms++ % JERK_MS.length]}ms`);
    if (element.hasAttribute("data-mirror")) style.setProperty("scale", "-1 1");
  });
};

/**
 * Lays out the caricatures in a rendered template: run after each render, as the render rewrites their styles, and
 * as their images load. Sized in percent of their box, they scale as one item, however the template sizes them.
 */
export const layoutCaricatures = (root: ParentNode): void =>
  root.querySelectorAll<HTMLElement>(CARICATURE_SELECTOR).forEach(layOut);

/** Lays out the caricature an image that has just loaded belongs to, if any. */
export const layoutOnLoad = (event: { target: EventTarget | null }): void => {
  const caricature = event.target instanceof Element ? event.target.parentElement : null;
  if (caricature?.matches(CARICATURE_SELECTOR)) layOut(caricature as HTMLElement);
};

/** Set on a caricature while it speaks, which starts its parts' animation. */
const SPEAKING_ATTRIBUTE = "data-speaking";

/** Each speaking caricature's sound, if it has one, and how to end the `speak` action it belongs to. */
const speeches = new WeakMap<Element, { audio?: HTMLAudioElement; end: () => void }>();

/** The caricatures in a scene matching a selector. */
export const caricaturesIn = (scope: string, selector: string): HTMLElement[] =>
  sceneRoots(scope).flatMap((root) =>
    [...root.querySelectorAll<HTMLElement>(selector)].filter((element) => element.matches(CARICATURE_SELECTOR)),
  );

/** Stops a caricature speaking: its parts go back to rest, its sound stops, and its `speak` action ends. */
const stopSpeaking = (caricature: Element): void => {
  const speech = speeches.get(caricature);
  speeches.delete(caricature);
  caricature.removeAttribute(SPEAKING_ATTRIBUTE);
  speech?.audio?.pause();
  speech?.end();
};

/**
 * Makes a scene's caricatures speak, or stop. `speak` leaves those already speaking as they are, and plays its sound
 * once for the rest, which stop as it ends, fails, or finds them gone with their scene; `settle` ends the action then,
 * or at once if there's no sound or no one to say it.
 * ponytail: caricatures that speak together share one sound, so stopping one of them stops it for all.
 */
export const runSpeechAction = (
  { scope, action, where }: { scope: string; action: GameSpeechAction; where: string },
  settle: () => void,
  resources: Record<string, string>,
): void => {
  const selector = "speak" in action ? action.speak : action.stopSpeaking;
  const caricatures = caricaturesIn(scope, selector);
  if (caricatures.length === 0) console.warn(`${where}: "${selector}" matches no caricature in the scene`);
  if ("stopSpeaking" in action) {
    caricatures.forEach(stopSpeaking);
    return settle();
  }
  const quiet = caricatures.filter((caricature) => !caricature.hasAttribute(SPEAKING_ATTRIBUTE));
  quiet.forEach((caricature) => caricature.setAttribute(SPEAKING_ATTRIBUTE, ""));
  const url = action.audio === undefined ? undefined : resources[action.audio];
  if (quiet.length === 0 || url === undefined) return settle();

  const audio = new Audio(url);
  const finish = () => quiet.forEach(stopSpeaking);
  quiet.forEach((caricature) => speeches.set(caricature, { audio, end: settle }));
  audio.addEventListener("ended", finish, { once: true });
  audio.addEventListener("error", finish, { once: true });
  audio.addEventListener("timeupdate", () => {
    if (!quiet.some((caricature) => caricature.isConnected)) finish();
  });
  audio.play().catch((error: unknown) => {
    console.warn(`${where}: "${action.audio}" didn't play (the page may need a click first):`, error);
    finish();
  });
};

/** A morph callback: keeps a speaking caricature speaking, though its template doesn't say so. */
export const keepSpeaking = (attribute: string, _node: Element, mutation: "update" | "remove"): boolean =>
  !(mutation === "remove" && attribute === SPEAKING_ATTRIBUTE);
