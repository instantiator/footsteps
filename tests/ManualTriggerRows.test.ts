import { describe, expect, it } from "vitest";
import type { ManualTriggerState } from "../src/components/core/ManualTriggersHook";
import { manualTriggerRows } from "../src/components/core/logic/ManualTriggerRows";
import type { PresenceState } from "../src/components/core/logic/PresenceOverrides";

const SCOPE = "overview:game-overview-stages";
const trigger = (id: string, order?: number, presence?: PresenceState): ManualTriggerState => ({
  scope: SCOPE,
  id,
  name: id,
  order,
  presence,
});

describe("manualTriggerRows", () => {
  it("puts ordered triggers first, lowest first, then a separator, then the rest in their own order", () => {
    const rows = manualTriggerRows([trigger("u1"), trigger("o2", 2), trigger("u2"), trigger("o1", 1)]);
    expect(rows.map((row) => (row === "separator" ? row : row.name))).toEqual(["o1", "o2", "separator", "u1", "u2"]);
  });

  it.each([
    ["only ordered", [trigger("a", 1), trigger("b", 2)]],
    ["only unordered", [trigger("a"), trigger("b")]],
  ])("has no separator with %s triggers", (_, states) => {
    expect(manualTriggerRows(states)).not.toContain("separator");
  });

  it("gives a manual-only trigger no symbols or suffix", () => {
    expect(manualTriggerRows([trigger("go")])).toEqual([
      { value: `${SCOPE}#go`, name: "go", symbols: undefined, suffix: "" },
    ]);
  });

  it.each([
    [{ detected: true, override: true, acting: true }, ["🔘", "✅", "🟢"], "(forced on)"],
    [{ detected: true, override: undefined, acting: true }, ["🔘", "➖", "🟢"], "(on)"],
    [{ detected: false, override: true, acting: true }, ["⚫", "✅", "🟢"], "(forced on)"],
    [{ detected: true, override: false, acting: false }, ["🔘", "❌", "🔴"], "(forced off)"],
    [{ detected: false, override: undefined, acting: false }, ["⚫", "➖", "🔴"], "(off)"],
  ] satisfies [PresenceState, string[], string][])("shows %o as %o %s", (presence, symbols, suffix) => {
    expect(manualTriggerRows([trigger("door", undefined, presence)])).toEqual([
      expect.objectContaining({ symbols, suffix }),
    ]);
  });
});
