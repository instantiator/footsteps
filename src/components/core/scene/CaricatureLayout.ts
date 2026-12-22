/**
 * Lays out a caricature's parts from their sizes and how they attach: shared by the game and the template checks, so
 * it imports nothing from the browser or Node.
 */

/** The parts a caricature can have: the head-top bobs and the arms jerk as it speaks; the rest keep still. */
export const CARICATURE_ROLES = ["head-top", "head-bottom", "torso", "arm", "leg"] as const;

/** The edges of a part that another can attach to. */
const EDGES = ["top", "bottom", "left", "right"] as const;
type Edge = (typeof EDGES)[number];

/**
 * Where a part attached at each edge turns about, as fractions of its width and height: where it meets its target, so
 * arms pivot at the shoulder.
 */
const PIVOTS: Record<Edge | "root", [number, number]> = {
  top: [0.5, 1],
  bottom: [0.5, 0],
  left: [1, 0],
  right: [0, 0],
  root: [0.5, 0.5],
};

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
  /** Whether it has `data-mirror`, to be drawn flipped left to right. */
  mirror?: boolean;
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
    parts: placed.map((box, index) => {
      // A flip turns about the pivot too, so a flipped part's box sits where the flip lands it back in its place, with
      // its pivot on the other side
      const [across, down] = PIVOTS[edges.get(index) ?? "root"];
      const shift = parts[index].mirror ? (2 * across - 1) * box.width : 0;
      return {
        left: (100 * (box.x + shift - left)) / width,
        top: (100 * (box.y - top)) / height,
        width: (100 * box.width) / width,
        height: (100 * box.height) / height,
        pivot: `${100 * (parts[index].mirror ? 1 - across : across)}% ${100 * down}%`,
        side: edges.get(index) === "right" ? -1 : 1,
      };
    }),
  };
};
