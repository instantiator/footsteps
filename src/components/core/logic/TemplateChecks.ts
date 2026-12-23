/**
 * Checks on a template's text that need nothing but the text: shared by the resource validator and the scene renderer
 * page. This module imports nothing from the browser or Node, so both can use it.
 */
import { EXTENT_ATTRIBUTES, FLOOR_AREA_ATTRIBUTE, SURFACE_CLASSES } from "../layout/FloorSurfaceClasses.ts";
import { codePattern } from "../../../vision/qr/QrGeometry.ts";
import { layoutCaricature } from "../scene/CaricatureLayout.ts";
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

/**
 * Elements that wrap floor areas without `noClicks`. Floor areas paint beneath the rest of their template, so the
 * pointer and feet find the wrapper above them, and they aren't stepped on or clicked. Floor items paint above it.
 */
const wrapperWarnings = (text: string): string[] => {
  const open: { tag: ReturnType<typeof parseTag>; warned: boolean }[] = [];
  const warnings: string[] = [];
  for (const [markup] of text.matchAll(/<\/?[a-zA-Z][^>]*>/g)) {
    const tag = parseTag(markup.replace("</", "<"));
    if (markup.startsWith("</")) {
      const at = open.map((element) => element.tag.name).lastIndexOf(tag.name);
      if (at !== -1) open.length = at;
      continue;
    }
    if (tag.has(FLOOR_AREA_ATTRIBUTE))
      open
        .filter((wrapper) => !wrapper.warned && !wrapper.tag.classes.includes("noClicks"))
        .forEach((wrapper) => {
          wrapper.warned = true;
          const { name, classes, value } = wrapper.tag;
          const label = value("id")
            ? `#${value("id")}`
            : `<${name}${classes.length ? ` class="${classes.join(" ")}"` : ""}>`;
          warnings.push(
            `${label} wraps floor areas, so give it class="noClicks", or it takes feet and clicks from them`,
          );
        });
    if (!VOID_ELEMENTS.has(tag.name) && !markup.endsWith("/>")) open.push({ tag, warned: false });
  }
  return warnings;
};

/**
 * Why each caricature's parts can't be laid out, and caricatures without an id. A caricature's parts are the tags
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
    if (typeof layout === "string") messages.problems.push(`${id ? `#${id}` : "a caricature"}: ${layout}`);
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

/**
 * What a template's text gets wrong: `data-depth`, which has gone, QR position attributes that can't work, caricatures
 * whose parts can't be laid out, floor items and surfaces where they do nothing, and wrappers that hide them from feet.
 * `can25D` says whether its scene can ever show in 2.5D, and `layer` which layer the template draws into, if known.
 */
export const templateMessages = (text: string, can25D: boolean, layer?: LayerHint): TemplateMessages => {
  // Every layer is checked alike until there are checks for what belongs in which layer
  void layer;
  const caricatures = caricatureMessages(text);
  return {
    problems: [
      ...(/\bdata-depth\b/.test(text)
        ? ["data-depth is no longer supported; give the item data-floor-y (see game-data.md)"]
        : []),
      ...qrPositionProblems(text),
      ...caricatures.problems,
    ],
    warnings: [
      ...(can25D
        ? [...misplacedSurfaceAttributes(text), ...unknownExtents(text), ...wrapperWarnings(text)]
        : floorOnlyWarnings(text)),
      ...videoControlsWarnings(text),
      ...caricatures.warnings,
    ],
  };
};
