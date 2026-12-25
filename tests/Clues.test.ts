import { describe, expect, it } from "vitest";
import { fireRules } from "../src/components/core/logic/ActionRuns";
import { dismissClue, sceneClues, showClue, shownClue } from "../src/components/core/logic/Clues";
import { startSceneRuns } from "../src/components/core/logic/GameStateUtils";
import type { RuleEnvironment } from "../src/components/core/logic/RuleActions";
import { NO_EVENT } from "../src/components/core/logic/RuleActions";
import type { GameClueData } from "../src/entities/data/scenes/GameClueData";
import type { GameAction } from "../src/entities/data/scenes/GameSceneData";
import { createBlankGameState, type GameState } from "../src/entities/state/GameState";
import { challenge, game, stage } from "./data/GameBuilders";

const SCOPE = "challenge:s1:c1:challenge-in-progress";
const env: RuleEnvironment = { gameId: "g", expressions: new Map() };
const STAIRS: GameClueData = { name: "Puppycorn", text: "Up the stairs\nthere's a box" };
const KITCHEN: GameClueData = { name: "Reindeericorn", text: "In a room\nby a cold place" };

/** A game in stage s1, whose c1 scene is shown. */
const playing = (): GameState => {
  const state = createBlankGameState(game(["game-overview-stages"], [stage("s1", [challenge("c1")])]));
  return { ...state, current: { ...state.current, stageId: "s1" } };
};

/** The state after the shown scene's start rule does these actions. */
const doing = (state: GameState, ...actions: GameAction[]): GameState => {
  const component = state.gameData.stages[0].challenges[0].scenes[0].component;
  Object.assign(component, { rules: [{ on: { start: true }, do: actions }] });
  return fireRules(env, state, SCOPE, (trigger) => ("start" in trigger ? NO_EVENT : undefined));
};

const names = (state: GameState) => sceneClues(state)?.shown.map(({ name }) => name);

describe("clue scrolls", () => {
  it("show a clue, and list it among those the scene has shown", () => {
    const state = doing(playing(), { clue: STAIRS });
    expect(shownClue(state)).toMatchObject(STAIRS);
    expect(names(state)).toEqual(["Puppycorn"]);
  });

  it("show one clue at a time, the latest in place of the one before, and list both", () => {
    const state = showClue(showClue(playing(), SCOPE, STAIRS), SCOPE, KITCHEN);
    expect(shownClue(state)?.name).toBe("Reindeericorn");
    expect(names(state)).toEqual(["Puppycorn", "Reindeericorn"]);
  });

  it("list a clue shown twice once, with its latest text, and give each showing a new serial", () => {
    const once = showClue(playing(), SCOPE, STAIRS);
    const twice = showClue(once, SCOPE, { ...STAIRS, text: "Changed" });
    expect(sceneClues(twice)?.shown).toEqual([{ ...STAIRS, text: "Changed" }]);
    expect(shownClue(twice)?.serial).not.toBe(shownClue(once)?.serial);
  });

  it("go, and start a fresh list, once the scene's run is over", () => {
    const ended = startSceneRuns(showClue(playing(), SCOPE, STAIRS), [SCOPE]);
    expect(shownClue(ended)).toBeUndefined();
    expect(sceneClues(ended)).toBeUndefined();
    expect(names(showClue(ended, SCOPE, KITCHEN))).toEqual(["Reindeericorn"]);
  });

  it("don't show for a scene that isn't shown", () => {
    const state = showClue(playing(), "challenge:s9:c9:challenge-in-progress", STAIRS);
    expect(shownClue(state)).toBeUndefined();
    expect(sceneClues(state)).toBeUndefined();
  });

  it("play a clue's sound, stopping with its scene", () => {
    const state = showClue(playing(), SCOPE, { ...STAIRS, sound: "chime" });
    expect(state.session.effects.map(({ effect, scope }) => [effect, scope])).toEqual([
      [{ sound: "chime", stopWithScene: true }, SCOPE],
    ]);
  });

  it("are dismissed by dismissClue, staying listed", () => {
    const state = doing(showClue(playing(), SCOPE, STAIRS), { dismissClue: true });
    expect(shownClue(state)).toBeUndefined();
    expect(names(state)).toEqual(["Puppycorn"]);
    expect(dismissClue(state)).toBe(state);
  });

  it("are dismissed as a caricature starts speaking, but not as one stops", () => {
    const shown = showClue(playing(), SCOPE, STAIRS);
    expect(shownClue(doing(shown, { stopSpeaking: "#kitty" }))).toBeDefined();
    expect(shownClue(doing(shown, { speak: "#kitty" }))).toBeUndefined();
  });
});
