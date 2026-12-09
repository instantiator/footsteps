import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { publishedQr, useQrCodes } from "../src/components/core/QrRulesHook";
import type { SceneQr } from "../src/components/core/layout/QrScanning";
import { fireRules, NO_EVENT, type RuleEnvironment } from "../src/components/core/logic/GameRuleUtils";
import { getLayeredRenderData } from "../src/components/core/logic/RenderDataUtils";
import { compileGameRules } from "../src/components/core/logic/GameRuleCompile";
import { resolveQr } from "../src/components/core/logic/QrSettings";
import { createBlankGameState, NO_QR, type GameState } from "../src/entities/state/GameState";
import type { GameQrData } from "../src/entities/data/scenes/GameQrData";
import type { GameRule } from "../src/entities/data/scenes/GameSceneData";
import { challenge, game, stage } from "./data/GameBuilders";

/** A code with corners round (x, y), in scene %. */
const code = (id: number, text: string, x = 10, y = 10): SceneQr => ({
  id,
  text,
  corners: [
    { x, y },
    { x: x + 10, y },
    { x: x + 10, y: y + 10 },
    { x, y: y + 10 },
  ],
});

const CHALLENGE = { stageId: "s1", challengeId: "c1" };
const SCOPE = "challenge:s1:c1:challenge-in-progress";

/** A game playing stage s1, whose stages overview and challenge c1 have the given QR settings and rules. */
const playing = (overview?: GameQrData, challengeQr?: GameQrData, rules: GameRule[] = []): GameState => {
  const data = game(["game-overview-stages"], [stage("s1", [challenge("c1")], { showOverview: true })]);
  Object.assign(data.scenes[0], { qr: overview });
  Object.assign(data.stages[0].challenges[0].scenes[0], { qr: challengeQr });
  data.stages[0].challenges[0].scenes[0].component.rules = rules;
  const state = createBlankGameState(data);
  return { ...state, current: { ...state.current, stageId: "s1" } };
};

/** The game's QR settings as the scenes shown resolve them. */
const resolved = (state: GameState) => resolveQr(getLayeredRenderData(state, {}, "g"), state.session.qrScanning);

describe("publishedQr", () => {
  it("gives the count, texts, CSV and both sets of corners, rounded to a tenth", () => {
    const published = publishedQr([code(1, "a,b", 10.04), code(2, "c")]);
    expect(published).toMatchObject({ count: 2, texts: ["a,b", "c"], csv: '"a,b",c' });
    expect(published.corners[0][0]).toEqual({ x: 10, y: 10 });
    expect(published.screenCorners[1]).toEqual({
      topLeft: { x: 10, y: 10 },
      topRight: { x: 20, y: 10 },
      bottomRight: { x: 20, y: 20 },
      bottomLeft: { x: 10, y: 20 },
    });
  });

  it("is empty with no codes", () => {
    expect(publishedQr([])).toEqual(NO_QR);
  });
});

const env: RuleEnvironment = { gameId: "g", expressions: new Map() };

describe("useQrCodes", () => {
  /** The hook, over a game state it updates. */
  const render = (state: GameState, rulesEnv = env) =>
    renderHook(() => {
      const [gameState, setGameState] = useState(state);
      const stateRef = { current: gameState };
      const fire: Parameters<typeof useQrCodes>[1]["fire"] = (scope, pick) =>
        setGameState((previous) => fireRules(rulesEnv, previous, scope, pick));
      return { gameState, onCodes: useQrCodes(setGameState, { stateRef, fire }) };
    });

  it("publishes codes as they come and go", () => {
    const { result } = render(playing());
    act(() => result.current.onCodes([code(1, "a")], 0, []));
    expect(result.current.gameState.session.qr.texts).toEqual(["a"]);
    act(() => result.current.onCodes([], 10, []));
    expect(result.current.gameState.session.qr).toEqual(NO_QR);
  });

  it("publishes a moving code's corners at most qrUpdatesPerSecond a second", () => {
    const { result } = render(playing());
    act(() => result.current.onCodes([code(1, "a", 10)], 0, []));
    act(() => result.current.onCodes([code(1, "a", 20)], 50, []));
    expect(result.current.gameState.session.qr.corners[0][0].x).toBe(10);
    act(() => result.current.onCodes([code(1, "a", 30)], 100, []));
    expect(result.current.gameState.session.qr.corners[0][0].x).toBe(30);
  });

  it("leaves the state alone while nothing changes", () => {
    const { result } = render(playing());
    act(() => result.current.onCodes([code(1, "a")], 0, []));
    const before = result.current.gameState;
    act(() => result.current.onCodes([code(1, "a")], 500, []));
    expect(result.current.gameState).toBe(before);
  });

  it("submits each code's text once as it appears, and a correct one completes the challenge", () => {
    const { result } = render(playing());
    act(() => result.current.onCodes([code(1, "wrong")], 0, [CHALLENGE]));
    expect(result.current.gameState.stages[0].challengeStates[0].succeeded).toBe(false);
    act(() => result.current.onCodes([code(1, "wrong"), code(2, "answer")], 10, [CHALLENGE]));
    expect(result.current.gameState.stages[0].challengeStates[0].succeeded).toBe(true);
  });

  it("fires a scene's QR rules as their codes appear", () => {
    const rules: GameRule[] = [{ on: { qr: "appear", code: "door" }, do: [{ completeChallenge: true }] }];
    const { result } = render(playing(undefined, undefined, rules));
    act(() => result.current.onCodes([code(1, "window")], 0, []));
    expect(result.current.gameState.stages[0].challengeStates[0].succeeded).toBe(false);
    act(() => result.current.onCodes([code(1, "window"), code(2, "door")], 10, []));
    expect(result.current.gameState.stages[0].challengeStates[0].succeeded).toBe(true);
  });

  it("fires QR rules once the codes are published, so their conditions see them", () => {
    const rules: GameRule[] = [{ on: { qr: "appear" }, if: "game.qr.count == 1", do: [{ completeChallenge: true }] }];
    const state = playing(undefined, undefined, rules);
    const { result } = render(state, { gameId: "g", expressions: compileGameRules(state.gameData) });
    act(() => result.current.onCodes([code(1, "a")], 0, []));
    expect(result.current.gameState.stages[0].challengeStates[0].succeeded).toBe(true);
  });

  it("submits nothing without challenges to answer", () => {
    const { result } = render(playing());
    act(() => result.current.onCodes([code(1, "ANSWER")], 0, []));
    expect(result.current.gameState.stages[0].challengeStates[0].succeeded).toBe(false);
  });
});

describe("resolveQr", () => {
  it("doesn't scan unless a scene asks", () => {
    expect(resolved(playing())).toEqual({ scanning: false, outlineStyle: undefined, holdMs: 1000, autoSubmit: [] });
  });

  it("scans while any shown scene does, with the narrowest scene's settings", () => {
    const state = playing({ enabled: true, holdMs: 500, outlineStyle: { stroke: "red" } }, { holdMs: 200 });
    expect(resolved(state)).toEqual({ scanning: true, outlineStyle: { stroke: "red" }, holdMs: 200, autoSubmit: [] });
  });

  it("submits to challenges that ask, or whose broader scenes do", () => {
    expect(resolved(playing(undefined, { autoSubmit: true })).autoSubmit).toEqual([CHALLENGE]);
    expect(resolved(playing({ autoSubmit: true })).autoSubmit).toEqual([CHALLENGE]);
    expect(resolved(playing({ autoSubmit: true }, { autoSubmit: false })).autoSubmit).toEqual([]);
  });
});

describe("the qrScanning action", () => {
  const start = (state: GameState) => fireRules(env, state, SCOPE, () => NO_EVENT);

  it("turns scanning on or off for its scene's run", () => {
    const off = playing(undefined, { enabled: true }, [{ on: { start: true }, do: [{ qrScanning: false }] }]);
    expect(resolved(start(off)).scanning).toBe(false);
    const on = playing(undefined, undefined, [{ on: { start: true }, do: [{ qrScanning: true }] }]);
    expect(resolved(start(on)).scanning).toBe(true);
  });

  it("lasts only until the scene starts again", () => {
    const state = start(playing(undefined, undefined, [{ on: { start: true }, do: [{ qrScanning: true }] }]));
    const restarted = { ...state, session: { ...state.session, sceneRuns: { [SCOPE]: 99 } } };
    expect(resolved(restarted).scanning).toBe(false);
  });
});
