import { describe, expect, it } from "vitest";
import { PresenceOverrides, presenceOf, type ScenePresence } from "../src/components/core/logic/PresenceOverrides";

const DOOR: ScenePresence = { scope: "overview:game-overview-stages", interact: "near", target: "#door" };
const TREE: ScenePresence = { ...DOOR, target: "#tree" };

describe("presenceOf", () => {
  it.each([
    ["near-enter", { group: "near", edge: "enter" }],
    ["hand-exit", { group: "hand", edge: "exit" }],
    ["jump-onto", undefined],
    ["mouse-enter", undefined],
    ["click", undefined],
  ])("reads %s", (interaction, expected) => {
    expect(presenceOf(interaction)).toEqual(expected);
  });
});

describe("PresenceOverrides", () => {
  it("passes the camera's events, and follows them, with no override", () => {
    const presence = new PresenceOverrides();
    expect(presence.observe(DOOR, "enter", "1:door")).toBe(true);
    expect(presence.state(DOOR)).toEqual({ detected: true, override: undefined, acting: true });
    expect(presence.observe(DOOR, "exit", "1:door")).toBe(true);
    expect(presence.state(DOOR).acting).toBe(false);
  });

  it("forces on: one enter, then swallows the camera's events while it still follows them", () => {
    const presence = new PresenceOverrides();
    expect(presence.set(DOOR, true)).toBe("enter");
    expect(presence.observe(DOOR, "enter", "1:door")).toBe(false);
    expect(presence.state(DOOR)).toEqual({ detected: true, override: true, acting: true });
    expect(presence.observe(DOOR, "exit", "1:door")).toBe(false);
    expect(presence.state(DOOR)).toEqual({ detected: false, override: true, acting: true });
  });

  it("forces off over what is detected, as false is an override, not a fall-through", () => {
    const presence = new PresenceOverrides();
    presence.observe(DOOR, "enter", "1:door");
    expect(presence.set(DOOR, false)).toBe("exit");
    expect(presence.state(DOOR)).toEqual({ detected: true, override: false, acting: false });
  });

  it("clears back to what is detected, firing only if that differs", () => {
    const presence = new PresenceOverrides();
    presence.set(DOOR, true);
    expect(presence.set(DOOR, undefined)).toBe("exit");
    presence.observe(DOOR, "enter", "1:door");
    presence.set(DOOR, true);
    expect(presence.set(DOOR, undefined)).toBeUndefined();
  });

  it("gives no second edge for forcing the same way twice", () => {
    const presence = new PresenceOverrides();
    expect(presence.set(DOOR, true)).toBe("enter");
    expect(presence.set(DOOR, true)).toBeUndefined();
  });

  it("stays detected until every player has left", () => {
    const presence = new PresenceOverrides();
    presence.observe(DOOR, "enter", "1:door");
    presence.observe(DOOR, "enter", "2:door");
    presence.observe(DOOR, "exit", "1:door");
    expect(presence.state(DOOR).detected).toBe(true);
    presence.observe(DOOR, "exit", "2:door");
    expect(presence.state(DOOR).detected).toBe(false);
  });

  it("keeps each condition apart", () => {
    const presence = new PresenceOverrides();
    presence.set(DOOR, true);
    expect(presence.observe(TREE, "enter", "1:tree")).toBe(true);
    expect(presence.state(TREE).override).toBeUndefined();
  });

  it("forgets who is in a resetting scene but keeps its overrides, and drops them as it closes", () => {
    const presence = new PresenceOverrides();
    presence.observe(DOOR, "enter", "1:door");
    presence.set(TREE, false);
    presence.forget(DOOR.scope);
    expect(presence.state(DOOR).detected).toBe(false);
    expect(presence.state(TREE).override).toBe(false);
    presence.forget(DOOR.scope, false);
    expect(presence.state(TREE).override).toBeUndefined();
  });
});
