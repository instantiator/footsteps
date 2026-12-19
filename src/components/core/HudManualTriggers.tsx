import { useContext, useEffect, useState, type CSSProperties } from "react";
import HudListbox, { type HudListboxOption } from "./HudListbox";
import { hudControlStyle } from "./HudStyles";
import { ManualTriggersContext, type ManualTriggerControls, type ManualTriggerState } from "./ManualTriggersHook";
import { manualTriggerRows, manualTriggerValue, type ManualTriggerListItem } from "./logic/ManualTriggerRows";
import type { PresenceState } from "./logic/PresenceOverrides";

/** How often the menu reads the triggers again, so what the camera detects stays live. */
const REFRESH_MS = 250;

/** Colours for on and off where it matters (override, acting), and grey where it is only what the camera sees. */
const ON = "#1a7f37";
const OFF = "#c62828";
const MUTED = "#666";

/** The symbol columns, with "+" and "=" between them, then the name. */
const COLUMNS = "auto auto auto auto auto 1fr";

const centred: CSSProperties = { textAlign: "center" };
const muted: CSSProperties = { ...centred, color: MUTED };

/** The list's column headings: the three states, read left to right as a sum. */
const HEADER = (
  <>
    <span style={muted}>Detected</span>
    <span style={muted}>+</span>
    <span style={centred}>Override</span>
    <span style={muted}>=</span>
    <span style={centred}>Acting</span>
    <span />
  </>
);

/** A trigger's row in the list. */
const optionOf = (item: ManualTriggerListItem): HudListboxOption | "separator" => {
  if (item === "separator") return item;
  const name = (
    <span>
      {item.name} {item.suffix && <span style={{ color: MUTED }}>{item.suffix}</span>}
    </span>
  );
  const cells = item.symbols ? (
    <>
      <span style={centred}>{item.symbols[0]}</span>
      <span style={muted}>+</span>
      <span style={centred}>{item.symbols[1]}</span>
      <span style={muted}>=</span>
      <span style={centred}>{item.symbols[2]}</span>
      {name}
    </>
  ) : (
    <>
      <span style={{ ...muted, gridColumn: "1 / 6", fontStyle: "italic" }}>Manual trigger</span>
      {name}
    </>
  );
  return { value: item.value, label: `${item.name} ${item.suffix}`.trim(), cells };
};

/** On or off in a colour; "none" in grey, for no override. */
const Word = ({ on, vivid }: { on: boolean | undefined; vivid: boolean }) => (
  <b style={{ color: on === undefined || !vivid ? MUTED : on ? ON : OFF }}>
    {on === undefined ? "none" : on ? "on" : "off"}
  </b>
);

/** The chosen override trigger's states, spelled out. */
const StatusRow = ({ detected, override, acting }: PresenceState) => (
  <output aria-label="Trigger state" style={{ ...hudControlStyle, padding: 0, color: MUTED }}>
    Detected: <Word on={detected} vivid={false} /> + Override: <Word on={override} vivid /> = Acting:{" "}
    <Word on={acting} vivid />
  </output>
);

/** The shown scenes' triggers, read again every {@link REFRESH_MS}, and at once after the menu changes them. */
function useTriggerStates(controls: ManualTriggerControls | undefined) {
  const [states, setStates] = useState<ManualTriggerState[]>(() => controls?.states() ?? []);
  useEffect(() => {
    if (!controls) return;
    const timer = setInterval(() => setStates(controls.states()), REFRESH_MS);
    return () => clearInterval(timer);
  }, [controls]);
  return { states, refresh: () => controls && setStates(controls.states()) };
}

const buttonStyle = { ...hudControlStyle, flex: 1 };

/**
 * The shown scenes' manual triggers: a list to pick one, Fire once, and for one with overrides Set on, Set off and
 * Clear, with what it is doing. Nothing shows when no shown scene has any.
 */
export default function HudManualTriggers() {
  const controls = useContext(ManualTriggersContext);
  const { states, refresh } = useTriggerStates(controls);
  const [chosen, setChosen] = useState<string>();
  if (!controls || states.length === 0) return null;
  const picked = states.find((state) => manualTriggerValue(state) === chosen);
  const act = (change: (trigger: ManualTriggerState) => void) => {
    if (!picked) return;
    change(picked);
    refresh();
  };
  const override = picked?.presence?.override;
  const set = (value: boolean | undefined) => act(({ scope, id }) => controls.set(scope, id, value));
  return (
    <>
      <HudListbox
        label="Manual trigger"
        placeholder="Manual trigger..."
        items={manualTriggerRows(states).map(optionOf)}
        header={states.some(({ presence }) => presence) ? HEADER : undefined}
        columns={COLUMNS}
        value={picked && chosen}
        onChange={setChosen}
      />
      <button
        style={hudControlStyle}
        disabled={!picked}
        onClick={() => act(({ scope, id }) => controls.fire(scope, id))}
      >
        Fire once
      </button>
      {picked?.presence && (
        <>
          <div style={{ display: "flex", gap: 6 }}>
            <button style={buttonStyle} disabled={override === true} onClick={() => set(true)}>
              Set on
            </button>
            <button style={buttonStyle} disabled={override === false} onClick={() => set(false)}>
              Set off
            </button>
            <button style={buttonStyle} disabled={override === undefined} onClick={() => set(undefined)}>
              Clear
            </button>
          </div>
          <StatusRow {...picked.presence} />
        </>
      )}
    </>
  );
}
