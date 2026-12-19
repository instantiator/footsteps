import type { ManualTriggerState } from "../ManualTriggersHook";
import type { PresenceState } from "./PresenceOverrides";

/** The symbols for each column: detected is muted, override and acting are vivid, so "what is happening" stands out. */
const PRESENCE_SYMBOLS = {
  detected: { on: "🔘", off: "⚫" },
  override: { on: "✅", off: "❌", none: "➖" },
  acting: { on: "🟢", off: "🔴" },
} as const;

/** A manual trigger as a row of the menu's list. */
export interface ManualTriggerRow {
  /** Identifies it across refreshes: its scene and id. */
  value: string;
  /** Its name. */
  name: string;
  /** Detected, override and acting, for a trigger with overrides; undefined for a manual-only one. */
  symbols?: [string, string, string];
  /** A short reminder of what it is doing, eg. "(forced on)"; empty for a manual-only one. */
  suffix: string;
}

/** The list's rows: triggers, and the break between the ordered and unordered ones. */
export type ManualTriggerListItem = ManualTriggerRow | "separator";

/** How a trigger is told apart in the list. */
export const manualTriggerValue = ({ scope, id }: Pick<ManualTriggerState, "scope" | "id">): string => `${scope}#${id}`;

const onOff = (on: boolean): "on" | "off" => (on ? "on" : "off");

/** The symbols for a condition's three states. */
const symbolsOf = ({ detected, override, acting }: PresenceState): [string, string, string] => [
  PRESENCE_SYMBOLS.detected[onOff(detected)],
  PRESENCE_SYMBOLS.override[override === undefined ? "none" : onOff(override)],
  PRESENCE_SYMBOLS.acting[onOff(acting)],
];

/** What a condition is doing, in a word or two. */
const suffixOf = ({ override, acting }: PresenceState): string =>
  override === undefined ? `(${onOff(acting)})` : `(forced ${onOff(override)})`;

const rowOf = (state: ManualTriggerState): ManualTriggerRow => ({
  value: manualTriggerValue(state),
  name: state.name,
  symbols: state.presence && symbolsOf(state.presence),
  suffix: state.presence ? suffixOf(state.presence) : "",
});

/**
 * The menu's rows for the shown scenes' manual triggers: those with an `order` first, lowest first, then a separator,
 * then the rest in the order the game gives them. The separator is only there when there are both.
 */
export const manualTriggerRows = (states: ManualTriggerState[]): ManualTriggerListItem[] => {
  const ordered = states
    .filter(({ order }) => order !== undefined)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map(rowOf);
  const unordered = states.filter(({ order }) => order === undefined).map(rowOf);
  return ordered.length > 0 && unordered.length > 0
    ? [...ordered, "separator", ...unordered]
    : [...ordered, ...unordered];
};
