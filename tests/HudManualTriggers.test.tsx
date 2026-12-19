import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import HudManualTriggers from "../src/components/core/HudManualTriggers";
import {
  ManualTriggersContext,
  type ManualTriggerControls,
  type ManualTriggerState,
} from "../src/components/core/ManualTriggersHook";
import type { PresenceState } from "../src/components/core/logic/PresenceOverrides";

const SCOPE = "overview:game-overview-stages";

/** Controls over these triggers, recording what the menu asks of them. */
const controlsOver = (states: ManualTriggerState[]): ManualTriggerControls => ({
  states: () => states,
  fire: vi.fn(),
  set: vi.fn(),
});

const renderWith = (states: ManualTriggerState[]) => {
  const controls = controlsOver(states);
  render(
    <ManualTriggersContext.Provider value={controls}>
      <HudManualTriggers />
    </ManualTriggersContext.Provider>,
  );
  return controls;
};

const door = (presence: PresenceState): ManualTriggerState => ({ scope: SCOPE, id: "door", name: "Door", presence });
const PLAY: ManualTriggerState = { scope: SCOPE, id: "play", name: "Play video" };

const pick = (name: string) => {
  fireEvent.click(screen.getByRole("button", { name: /^Manual trigger:/ }));
  fireEvent.click(screen.getByRole("option", { name: new RegExp(`^${name}`) }));
};
const button = (name: string) => screen.getByRole("button", { name });

describe("HudManualTriggers", () => {
  it("shows nothing without triggers", () => {
    const { container } = render(<HudManualTriggers />);
    expect(container).toBeEmptyDOMElement();
  });

  it("has Fire once disabled until a trigger is picked, then fires it", () => {
    const controls = renderWith([PLAY]);
    expect(button("Fire once")).toBeDisabled();
    pick("Play video");
    fireEvent.click(button("Fire once"));
    expect(controls.fire).toHaveBeenCalledWith(SCOPE, "play");
    expect(screen.queryByRole("button", { name: "Set on" })).toBeNull();
  });

  it.each([
    ["no override", undefined, { "Set on": true, "Set off": true, Clear: false }],
    ["an override on", true, { "Set on": false, "Set off": true, Clear: true }],
    ["an override off", false, { "Set on": true, "Set off": false, Clear: true }],
  ] satisfies [string, boolean | undefined, Record<string, boolean>][])(
    "enables the override buttons that change something, with %s",
    (_, override, enabled) => {
      renderWith([door({ detected: false, override, acting: override ?? false })]);
      pick("Door");
      for (const [name, isEnabled] of Object.entries(enabled)) {
        if (isEnabled) expect(button(name)).toBeEnabled();
        else expect(button(name)).toBeDisabled();
      }
    },
  );

  it("sets and clears the override of the picked trigger", () => {
    const controls = renderWith([door({ detected: true, override: false, acting: false })]);
    pick("Door");
    fireEvent.click(button("Set on"));
    fireEvent.click(button("Clear"));
    expect(controls.set).toHaveBeenNthCalledWith(1, SCOPE, "door", true);
    expect(controls.set).toHaveBeenNthCalledWith(2, SCOPE, "door", undefined);
  });

  it("spells out the picked trigger's states, and marks it in the list", () => {
    renderWith([door({ detected: true, override: false, acting: false }), PLAY]);
    pick("Door");
    expect(screen.getByRole("status", { name: "Trigger state" })).toHaveTextContent(
      "Detected: on + Override: off = Acting: off",
    );
    expect(button("Manual trigger: Door (forced off)")).toBeInTheDocument();
    fireEvent.click(button("Manual trigger: Door (forced off)"));
    expect(screen.getByRole("option", { name: "Door (forced off)" })).toHaveTextContent("🔘+❌=🔴");
    expect(screen.getByRole("option", { name: "Play video" })).toHaveTextContent("Manual trigger");
  });
});
