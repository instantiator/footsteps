import { describe, expect, it } from "vitest";
import { getWatchedSelectors, watchedSelectorsStyle } from "../src/components/core/logic/CameraRules";
import { createBlankGameState } from "../src/entities/state/GameState";
import type { GameRule } from "../src/entities/data/scenes/GameSceneData";
import { challenge, game, stage } from "./data/GameBuilders";

/** A game whose title scene has the given rules, and a stage scene with a rule of its own. */
const withTitleRules = (rules: GameRule[]) => {
  const data = game(["game-overview-title"], [stage("s1", [challenge("c1")])]);
  data.scenes[0] = { ...data.scenes[0], component: { ...data.scenes[0].component, rules } };
  const [inStage] = data.stages[0].challenges[0].scenes;
  data.stages[0].challenges[0].scenes[0] = {
    ...inStage,
    component: { ...inStage.component, rules: [{ on: { interact: "click", target: "#hidden" }, do: [] }] },
  };
  return createBlankGameState(data);
};

describe("getWatchedSelectors", () => {
  it("lists click, hover and camera rules' targets for the shown scenes only", () => {
    const state = withTitleRules([
      { on: { interact: "click", target: "#go" }, do: [] },
      { on: { interact: ["mouse-enter", "foot-enter"], target: ".mat, .rug" }, do: [] },
      { on: { start: true }, do: [] },
    ]);
    expect(getWatchedSelectors(state)).toEqual([
      { scope: "overview:game-overview-title", selector: "#go" },
      { scope: "overview:game-overview-title", selector: ".mat, .rug" },
    ]);
  });
});

describe("watchedSelectorsStyle", () => {
  it("gives each watched element the pointer within its scene, once, at zero specificity", () => {
    const scope = "challenge:c1";
    const style = watchedSelectorsStyle([
      { scope, selector: ".mat, .rug" },
      { scope, selector: ".mat, .rug" },
    ]);
    expect(style).toBe(':where([data-scene-scope="challenge:c1"] :is(.mat, .rug)) { pointer-events: auto; }');
  });

  it("leaves out a selector that could break out of its rule", () => {
    expect(watchedSelectorsStyle([{ scope: "challenge:c1", selector: "a} body {display:none" }])).toBe("");
  });
});
