/** An ancestor that forms a stacking context, and the property that makes it one. */
export interface StackingContext {
  /** The ancestor. */
  ancestor: Element;
  /** The property's name. */
  property: string;
}

/**
 * The first ancestor strictly between an element and `stop` that forms a stacking context, so that the element's
 * z-index only sorts inside it. Self-contained, so browser tests can run it in the page.
 */
export function stackingContextOf(element: Element, stop: Element): StackingContext | undefined {
  // Properties that form a stacking context when set at all, and the values that mean unset (jsdom reports unset as "")
  const effects = ["opacity", "transform", "translate", "rotate", "scale", "filter", "backdrop-filter", "perspective"];
  const whenSet = [...effects, "clip-path", "mask", "isolation", "mix-blend-mode"];
  const unset = ["", "1", "none", "normal", "auto", "static"];
  const formsContext = (style: CSSStyleDeclaration, parentDisplay: string): string | undefined => {
    const value = (name: string) => style.getPropertyValue(name);
    const isSet = (name: string) => !unset.includes(value(name));
    const willChange = value("will-change").split(/,\s*/);
    const checks: [string, boolean][] = [
      ...whenSet.map((name): [string, boolean] => [name, isSet(name)]),
      ["will-change", willChange.some((name) => whenSet.includes(name))],
      ["contain", /layout|paint|strict|content/.test(value("contain"))],
      ["z-index", isSet("z-index") && (isSet("position") || /flex|grid/.test(parentDisplay))],
    ];
    return checks.find(([, forms]) => forms)?.[0];
  };
  for (let node = element.parentElement; node && node !== stop; node = node.parentElement) {
    const parentDisplay = node.parentElement ? getComputedStyle(node.parentElement).display : "";
    const property = formsContext(getComputedStyle(node), parentDisplay);
    if (property) return { ancestor: node, property };
  }
  return undefined;
}

/** An element as an author would find it: its tag, then its id or else its first class. */
const labelOf = (element: Element): string =>
  element.tagName.toLowerCase() +
  (element.id ? `#${element.id}` : element.classList.length > 0 ? `.${element.classList[0]}` : "");

/** Tells the author which ancestor stops a floor item sorting among the players, and what to do about it. */
export const stackingContextWarning = ({ ancestor, property }: StackingContext, item: Element): string =>
  `${labelOf(ancestor)} sets ${property}, so ${labelOf(item)} can't sort among the players: move it onto the item itself`;

/** The warning for each floor item that sits in a stacking context of its own inside the interaction layer. */
export const stackingContextWarnings = (items: Iterable<Element>, layer: Element): Map<Element, string> =>
  new Map(
    [...items].flatMap((item) => {
      const context = stackingContextOf(item, layer);
      return context ? [[item, stackingContextWarning(context, item)] as const] : [];
    }),
  );
