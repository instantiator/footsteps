import type { ResourceProblem } from "./resource-checks.ts";

/**
 * CSS shorthands, the longhands each one sets, and the longhand an author most likely meant instead.
 * ponytail: the common families only; add one when game data uses another.
 */
const SHORTHANDS: Record<string, { longhands: RegExp; instead: string }> = {
  background: { longhands: /^background[A-Z]/, instead: 'backgroundColor: "black"' },
  margin: { longhands: /^margin[A-Z]/, instead: 'marginTop: "1vh"' },
  padding: { longhands: /^padding[A-Z]/, instead: 'paddingTop: "1vh"' },
  border: { longhands: /^border(?!.*Radius)(?!Collapse|Spacing)[A-Z]/, instead: 'borderColor: "white"' },
  font: { longhands: /^(font[A-Z]|lineHeight$)/, instead: 'fontSize: "4vh"' },
  inset: { longhands: /^(top|right|bottom|left)$/, instead: 'top: "0"' },
  flex: { longhands: /^flex(Grow|Shrink|Basis)$/, instead: "flexGrow: 1" },
  gap: { longhands: /^(rowGap|columnGap)$/, instead: 'rowGap: "1vh"' },
  outline: { longhands: /^outline(Color|Style|Width)$/, instead: 'outlineColor: "white"' },
  overflow: { longhands: /^overflow[XY]$/, instead: 'overflowY: "hidden"' },
  transition: { longhands: /^transition[A-Z]/, instead: 'transitionDuration: "1s"' },
  animation: { longhands: /^animation[A-Z]/, instead: 'animationDuration: "1s"' },
};

/** What is wrong with one style object, the impact, and the two ways to fix it; one message for each shorthand. */
const shorthandMessages = (style: Record<string, unknown>): string[] =>
  Object.entries(SHORTHANDS).flatMap(([shorthand, { longhands, instead }]) => {
    const mixed = Object.keys(style).filter((key) => longhands.test(key));
    if (!(shorthand in style) || mixed.length === 0) return [];
    return [
      `sets the shorthand "${shorthand}" together with ${mixed.join(", ")}. ` +
        `When the style changes, React can drop ${mixed.length > 1 ? "those longhands" : "that longhand"} ` +
        `while "${shorthand}" stays, so ${mixed.length > 1 ? "they" : "it"} may stop applying (an image can vanish, ` +
        `a size or position can reset). Fix: either replace "${shorthand}" with the longhand you meant ` +
        `(eg. ${instead}), or put everything in "${shorthand}" alone.`,
    ];
  });

/** True for a JSON object, as opposed to an array or a primitive. */
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Every style object in game data (any `…Style` key) that mixes a CSS shorthand with its longhands. */
export function styleShorthandWarnings(data: unknown, path = ""): ResourceProblem[] {
  if (Array.isArray(data)) return data.flatMap((item, index) => styleShorthandWarnings(item, `${path}[${index}]`));
  if (!isObject(data)) return [];
  return Object.entries(data).flatMap(([key, value]) => {
    const keyPath = path === "" ? key : `${path}.${key}`;
    const own =
      key.endsWith("Style") && isObject(value)
        ? shorthandMessages(value).map((message) => ({ path: keyPath, message }))
        : [];
    return [...own, ...styleShorthandWarnings(value, keyPath)];
  });
}
