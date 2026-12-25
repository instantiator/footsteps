/**
 * Checks on a template's text that need nothing but the text: shared by the resource validator and the scene renderer
 * page. This module imports nothing from the browser or Node, so both can use it.
 */
import { EXTENT_ATTRIBUTES, FLOOR_AREA_ATTRIBUTE, SURFACE_CLASSES } from "../layout/FloorSurfaceClasses.ts";
import { codePattern } from "../../../vision/qr/QrGeometry.ts";
import { layoutCaricature } from "../scene/CaricatureLayout.ts";
import { MOTION_ATTRIBUTES } from "../scene/CaricatureMotion.ts";
import { ATTACHMENT_PLACES, PLAYER_ATTACHMENT_ATTRIBUTE } from "../scene/PlayerAttachmentNames.ts";
import type { LayerHint } from "../scene/GameSceneComponent.tsx";

/** What a template's text gets wrong. */
export interface TemplateMessages {
  /** What stops the template working. */
  problems: string[];
  /** What is probably a mistake, but doesn't stop it working. */
  warnings: string[];
}

/** A class attribute naming a floor surface as a whole class name. */
const SURFACE_CLASS = new RegExp(`class\\s*=\\s*["'][^"']*(?<![\\w-])(${SURFACE_CLASSES.join("|")})(?![\\w-])`);

/** What does nothing outside a 2.5D scene: floor items, and floor surfaces. */
const floorOnlyWarnings = (text: string) => [
  ...(/\bdata-floor-(?!area)/.test(text) ? ["data-floor-* does nothing here, as this scene never shows in 2.5D"] : []),
  ...(SURFACE_CLASS.test(text) ||
  text.includes(FLOOR_AREA_ATTRIBUTE) ||
  /\bdata-(wall-distance|fill-height|fill-width|fill-edge|extent-(rear|front|left|right))\b/.test(text)
    ? ["floor surfaces do nothing here, as this scene never shows in 2.5D"]
    : []),
];

const WALLS = ["rear-wall", "left-wall", "right-wall", "front-wall"];
const BACKGROUNDS = ["rear-background", "left-background", "right-background"];

/** The side and the rear and front surfaces, whose ends can reach further. */
const SIDES = ["left-wall", "right-wall", "left-background", "right-background"];
const ACROSS = ["rear-wall", "front-wall", "rear-background"];

/** The surface attributes that only shape some surfaces, which ones, and what each does. */
const SURFACE_ATTRIBUTES = [
  { name: "data-extent-rear", on: SIDES, does: "sets how far back a side wall or background reaches" },
  { name: "data-extent-front", on: SIDES, does: "sets how far forward a side wall or background reaches" },
  { name: "data-extent-left", on: ACROSS, does: "sets how far left a rear or front wall reaches" },
  { name: "data-extent-right", on: ACROSS, does: "sets how far right a rear or front wall reaches" },
  { name: "data-fill-height", on: [...WALLS, ...BACKGROUNDS], does: "stretches a wall or background up to the top" },
  {
    name: "data-fill-width",
    on: ["rear-wall", "front-wall", "rear-background"],
    does: "stretches a rear or front wall, or the rear background, to the sides",
  },
  {
    name: "data-fill-edge",
    on: ["left-wall", "right-wall", "left-background", "right-background"],
    does: "picks which end of a side wall or background reaches the top",
  },
  { name: "data-floor-depth", on: ["floor-background"], does: "lowers the floor background" },
];

/** A start tag's name, its class names, whether it has an attribute, and its value. */
const parseTag = (tag: string) => ({
  name: /^<([a-zA-Z][\w-]*)/.exec(tag)![1].toLowerCase(),
  classes: /\bclass\s*=\s*["']([^"']*)["']/.exec(tag)?.[1].split(/\s+/) ?? [],
  has: (name: string) => new RegExp(`\\s${name}(?=[\\s=/>])`).test(tag),
  value: (name: string) => new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`).exec(tag)?.[1],
});

/** A parsed start tag. */
type Tag = ReturnType<typeof parseTag>;

/** Each start tag in a template's text. */
const startTags = (text: string) => [...text.matchAll(/<[a-zA-Z][^>]*>/g)].map(([tag]) => parseTag(tag));

/** Elements that have no end tag, so never wrap anything. */
const VOID_ELEMENTS = new Set([
  "area",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);

/** Pointer classes scene layers make redundant: they let the pointer through unless something takes it. */
const POINTER_CLASSES = ["noClicks", "childClicksOnly"];

/** Elements given a pointer class that scene layers make redundant, as they let the pointer through themselves. */
const pointerClassWarnings = (text: string): string[] =>
  startTags(text).flatMap(({ classes }) =>
    POINTER_CLASSES.filter((name) => classes.includes(name)).map(
      (name) =>
        `class="${name}" is no longer needed: scenes let the pointer through everything but controls, takesClicks and the elements rules watch; remove it`,
    ),
  );

/** Why a caricature's motion attribute can't work: a factor is a chance, 0 to 1, a time more than 0, a level a number. */
const motionProblem = (attribute: string, value: string): string | undefined => {
  if (value.includes("{{")) return undefined;
  const number = Number(value);
  const kind = attribute.endsWith("-factor")
    ? "a number from 0 to 1"
    : attribute.endsWith("-ms")
      ? "more than 0 ms"
      : "a number";
  const ok =
    value.trim() !== "" &&
    Number.isFinite(number) &&
    (kind === "a number" || (kind === "more than 0 ms" ? number > 0 : number >= 0 && number <= 1));
  return ok ? undefined : `${attribute}="${value}" should be ${kind}`;
};

/**
 * Why each caricature's parts can't be laid out, or its motion attributes can't work, and caricatures without an id. A caricature's parts are the tags
 * with a `data-role` after it, up to the next caricature.
 * ponytail: parts are found by order, not nesting; parse the markup if templates put other `data-role` tags after one.
 */
const caricatureMessages = (text: string): TemplateMessages => {
  const tags = startTags(text);
  const messages: TemplateMessages = { problems: [], warnings: [] };
  tags.forEach((tag, index) => {
    if (!tag.has("data-caricature")) return;
    const next = tags.findIndex((other, at) => at > index && other.has("data-caricature"));
    const parts = tags
      .slice(index + 1, next === -1 ? undefined : next)
      .filter((part) => part.has("data-role"))
      .map((part) => ({
        id: part.value("id"),
        role: part.value("data-role") ?? "",
        width: 1,
        height: 1,
        attach: part.value("data-attach"),
        offset: part.value("data-offset"),
      }));
    const id = tag.value("id");
    const layout = layoutCaricature(parts);
    const name = id ? `#${id}` : "a caricature";
    if (typeof layout === "string") messages.problems.push(`${name}: ${layout}`);
    for (const attribute of Object.keys(MOTION_ATTRIBUTES)) {
      const value = tag.value(attribute);
      const problem = value === undefined ? undefined : motionProblem(attribute, value);
      if (problem) messages.problems.push(`${name}: ${problem}`);
    }
    if (!id) messages.warnings.push("a caricature has no id, which rules need to find it and re-renders to keep it");
  });
  return messages;
};

/** A surface attribute on an element it does nothing for, such as `data-fill-width` on a side wall. */
const misplacedSurfaceAttributes = (text: string) =>
  startTags(text).flatMap(({ classes, has }) =>
    SURFACE_ATTRIBUTES.filter(({ name, on }) => has(name) && !classes.some((kind) => on.includes(kind))).map(
      ({ name, does }) => `${name} does nothing here: it only ${does}`,
    ),
  );

/** Each value a template gives an attribute. */
const attributeValues = (text: string, attribute: string): string[] =>
  [...text.matchAll(new RegExp(`\\s${attribute}\\s*=\\s*["']([^"']*)["']`, "g"))].map(([, value]) => value);

/** An extent that is neither a number nor one of its attribute's keywords, which is ignored. */
const unknownExtents = (text: string) =>
  Object.values(EXTENT_ATTRIBUTES).flatMap(({ attribute, keywords }) =>
    attributeValues(text, attribute)
      .map((value) => value.trim())
      .filter((value) => {
        const known = keywords.some((keyword) => keyword === value);
        return !known && (value === "" || !Number.isFinite(Number(value)));
      })
      .map((value) => `${attribute}="${value}" is ignored: give a number of floor units, or ${keywords.join(" or ")}`),
  );

/** A QR position index that isn't a whole number, or a match pattern that doesn't compile. */
const qrPositionProblems = (text: string) => [
  ...attributeValues(text, "data-qr-position-index")
    .filter((value) => !/^\s*-?\d+\s*$/.test(value))
    .map(
      (value) => `data-qr-position-index="${value}" must be a whole number, counting back from the last if negative`,
    ),
  ...attributeValues(text, "data-qr-position-match").flatMap((value) => {
    try {
      codePattern(value);
      return [];
    } catch (error) {
      return [`data-qr-position-match="${value}" doesn't compile: ${error instanceof Error ? error.message : error}`];
    }
  }),
];

/** A video showing its own controls, which players can't use; the game shows them in debug mode. */
const videoControlsWarnings = (text: string) =>
  startTags(text).some(({ name, has }) => name === "video" && has("controls"))
    ? ["a video has controls, which players can't use; debug mode shows them anyway, so leave them off"]
    : [];

/** The surfaces that stand among the players, or in front of them, rather than painting beneath them. */
const STANDING_SURFACES = [...WALLS, "screen-foreground"];

/** Elements that belong in one layer: what each is, where it belongs, why, and how to tell one. */
const LAYER_KINDS: { what: string; belongs: LayerHint; why: string; is: (tag: Tag) => boolean }[] = [
  {
    what: "a floor item (data-floor-y)",
    belongs: "interaction",
    why: "only there does it sort among the players",
    is: ({ has }) => has("data-floor-y"),
  },
  {
    what: "a wall or screen-foreground",
    belongs: "interaction",
    why: "it stands among the players, or in front of them",
    is: ({ classes }) => classes.some((name) => STANDING_SURFACES.includes(name)),
  },
  {
    what: "a floor area or background surface",
    belongs: "background",
    why: "it paints beneath everything that stands on the floor",
    is: ({ classes, has }) =>
      has(FLOOR_AREA_ATTRIBUTE) ||
      classes.some((name) => SURFACE_CLASSES.some((surface) => surface === name) && !STANDING_SURFACES.includes(name)),
  },
];

/** The template field for each layer. */
const LAYER_FIELDS: Record<LayerHint, string> = {
  background: "backgroundTemplate",
  interaction: "interactionTemplate",
  overlay: "overlayTemplate",
};

/** Each kind of element in a layer it doesn't belong to, once, with the template it belongs in. */
const wrongLayerProblems = (text: string, layer: LayerHint) => {
  const tags = startTags(text);
  return LAYER_KINDS.filter(({ belongs, is }) => belongs !== layer && tags.some(is)).map(
    ({ what, belongs, why }) => `${what} is in ${LAYER_FIELDS[layer]}: move it to ${LAYER_FIELDS[belongs]}, as ${why}`,
  );
};

/** An inline style that makes its element a stacking context, and so keeps floor items inside from the players. */
const STACKING_STYLES: { property: string; unless: RegExp }[] = [
  { property: "opacity", unless: /^1(\.0*)?$/ },
  { property: "transform", unless: /^none$/ },
  { property: "filter", unless: /^none$/ },
  { property: "isolation", unless: /^auto$/ },
  { property: "mix-blend-mode", unless: /^normal$/ },
  { property: "will-change", unless: /^auto$/ },
  { property: "contain", unless: /^none$/ },
];

/** The inline style property that makes an element a stacking context, if any. */
const stackingProperty = ({ value }: Tag): string | undefined => {
  const declarations = new Map(
    (value("style") ?? "").split(";").flatMap((declaration) => {
      const at = declaration.indexOf(":");
      return at === -1 ? [] : [[declaration.slice(0, at).trim().toLowerCase(), declaration.slice(at + 1).trim()]];
    }),
  );
  const property = STACKING_STYLES.find(({ property, unless }) => {
    const set = declarations.get(property);
    return set !== undefined && !unless.test(set);
  })?.property;
  const positioned = !/^(static)?$/.test(declarations.get("position") ?? "");
  return property ?? (positioned && /^-?\d+$/.test(declarations.get("z-index") ?? "") ? "z-index" : undefined);
};

/** An element as a selector would name it: its tag, with its id, or else its first class. */
const labelOf = ({ name, classes, value }: Tag) =>
  `${name}${value("id") ? `#${value("id")}` : classes[0] ? `.${classes[0]}` : ""}`;

/** Elements with an inline style that keeps a floor item inside them from sorting among the players. */
const stackingProblems = (text: string): string[] => {
  const open: Tag[] = [];
  const problems = new Set<string>();
  for (const [markup] of text.matchAll(/<\/?[a-zA-Z][^>]*>/g)) {
    const tag = parseTag(markup.replace("</", "<"));
    if (markup.startsWith("</")) {
      const at = open.map(({ name }) => name).lastIndexOf(tag.name);
      if (at !== -1) open.length = at;
      continue;
    }
    if (tag.has("data-floor-y"))
      for (const wrapper of open) {
        const property = stackingProperty(wrapper);
        if (property)
          problems.add(
            `${labelOf(wrapper)} sets ${property}, so ${labelOf(tag)} can't sort among the players: move it onto the item itself`,
          );
      }
    if (!VOID_ELEMENTS.has(tag.name) && !markup.endsWith("/>")) open.push(tag);
  }
  return [...problems];
};

/** Player attachments that can't work: not on a `<template>`, or at a place on the body there isn't. */
const attachmentProblems = (text: string): string[] =>
  startTags(text).flatMap(({ name, has, value }) => {
    if (!has(PLAYER_ATTACHMENT_ATTRIBUTE)) return [];
    if (name !== "template") return [`${PLAYER_ATTACHMENT_ATTRIBUTE} goes on a <template>, not a <${name}>`];
    const place = value(PLAYER_ATTACHMENT_ATTRIBUTE) ?? "";
    return ATTACHMENT_PLACES.includes(place)
      ? []
      : [`${PLAYER_ATTACHMENT_ATTRIBUTE}="${place}" isn't a place on the body: use ${ATTACHMENT_PLACES.join(", ")}`];
  });

/** What a template gets wrong for the layer it draws into, in a scene that can show in 2.5D. */
const layerProblems = (text: string, layer: LayerHint | undefined): string[] =>
  layer === undefined
    ? []
    : [...wrongLayerProblems(text, layer), ...(layer === "interaction" ? stackingProblems(text) : [])];

/**
 * What a template's text gets wrong: unsupported `data-depth`, QR position attributes that can't work, caricatures
 * whose parts can't be laid out, floor items and surfaces where they do nothing or in the wrong layer, wrappers that
 * keep floor items from the players, and redundant pointer classes. `can25D` says whether its scene can ever
 * show in 2.5D, and `layer` which layer the template draws into, if known.
 */
export const templateMessages = (text: string, can25D: boolean, layer?: LayerHint): TemplateMessages => {
  const caricatures = caricatureMessages(text);
  return {
    problems: [
      ...(/\bdata-depth\b/.test(text)
        ? ["data-depth is no longer supported; give the item data-floor-y (see game-data.md)"]
        : []),
      ...qrPositionProblems(text),
      ...attachmentProblems(text),
      ...(can25D ? layerProblems(text, layer) : []),
      ...caricatures.problems,
    ],
    warnings: [
      ...(can25D ? [...misplacedSurfaceAttributes(text), ...unknownExtents(text)] : floorOnlyWarnings(text)),
      ...pointerClassWarnings(text),
      ...videoControlsWarnings(text),
      ...caricatures.warnings,
    ],
  };
};
