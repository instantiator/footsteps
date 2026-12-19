import { describe, expect, it } from "vitest";
import { compileGameRules } from "../src/components/core/logic/GameRuleCompile";
import type { GameData } from "../src/entities/data/GameData";
import type { GameRule } from "../src/entities/data/scenes/GameSceneData";
import type { GameManualTriggerData } from "../src/entities/data/scenes/GameTriggerData";
import { game } from "./data/GameBuilders";

const SCENE = "scenes[0] (game-overview-stages)";

/** A camera game whose overview has these manual triggers and rules. */
const gameWith = (manualTriggers: GameManualTriggerData[], rules: GameRule[]): GameData => {
  const data = game(["game-overview-stages"], []);
  data.scenes[0].component.manualTriggers = manualTriggers;
  data.scenes[0].component.rules = rules;
  data.scenes[0].avatar = { mode: "camera", fallback: "mouse" };
  return data;
};

const NEAR_DOOR: GameRule = { on: { interact: "near-enter", target: "#door", within: 10 }, do: [] };
const DOOR: GameManualTriggerData = {
  id: "door",
  name: "Near the door",
  overrides: [{ interact: "near", target: "#door" }],
};
const PLAY: GameManualTriggerData = { id: "play", name: "Play NPC video", order: 1 };

describe("manual triggers", () => {
  it("accepts manual-only and override triggers, with rules that use them", () => {
    expect(() =>
      compileGameRules(gameWith([DOOR, PLAY], [NEAR_DOOR, { on: { manual: "play" }, do: [{ set: { a: "1" } }] }])),
    ).not.toThrow();
  });

  it("accepts an override that only an exit rule listens for", () => {
    const exit: GameRule = { on: { interact: ["near-exit"], target: "#door", within: 10 }, do: [] };
    expect(() => compileGameRules(gameWith([DOOR], [exit]))).not.toThrow();
  });

  it("rejects a duplicate id", () => {
    expect(() => compileGameRules(gameWith([PLAY, { ...PLAY, name: "Again" }], []))).toThrow(
      `${SCENE} › manualTriggers[1].id: "play" is already a manual trigger here`,
    );
  });

  it("rejects a blank name", () => {
    expect(() => compileGameRules(gameWith([{ id: "x", name: " " }], []))).toThrow(
      `${SCENE} › manualTriggers[0].name: `,
    );
  });

  it("rejects an empty overrides list", () => {
    expect(() => compileGameRules(gameWith([{ ...PLAY, overrides: [] }], []))).toThrow(
      `${SCENE} › manualTriggers[0].overrides: leave it out`,
    );
  });

  it("rejects a rule naming a manual trigger the scene doesn't have", () => {
    expect(() => compileGameRules(gameWith([PLAY], [{ on: { manual: "nope" }, do: [] }]))).toThrow(
      `${SCENE} › rules[0].on.manual: there is no manual trigger "nope" in this scene`,
    );
  });

  it.each([
    ["no rule", []],
    ["a rule on another target", [{ ...NEAR_DOOR, on: { interact: "near-enter", target: "#tree", within: 10 } }]],
    ["a rule for another group", [{ on: { interact: "hand-enter", target: "#door" }, do: [] }]],
  ] satisfies [string, GameRule[]][])("rejects an override that %s listens for", (_, rules) => {
    expect(() => compileGameRules(gameWith([DOOR], rules))).toThrow(
      `${SCENE} › manualTriggers[0].overrides[0]: no rule listens for near-enter or -exit on "#door"`,
    );
  });

  it("rejects a manual rule targeting the event, as it fires for no element", () => {
    const rule: GameRule = { on: { manual: "play" }, do: [{ effect: "quake", target: "event" }] };
    expect(() => compileGameRules(gameWith([PLAY], [rule]))).toThrow(
      `${SCENE} › rules[0].do[0]: a manual rule fires for no element`,
    );
  });
});
