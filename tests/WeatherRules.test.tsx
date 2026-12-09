import { describe, expect, it, vi } from "vitest";
import { compileGameRules } from "../src/components/core/logic/GameRuleCompile";
import { fireRules, NO_EVENT, runWhens, type RuleEnvironment } from "../src/components/core/logic/GameRuleUtils";
import { getLayeredRenderData } from "../src/components/core/logic/RenderDataUtils";
import { resolveWeather, shownWeather } from "../src/components/core/logic/WeatherSettings";
import type { GameAction, GameRule } from "../src/entities/data/scenes/GameSceneData";
import type { GameWeatherData } from "../src/entities/data/scenes/GameWeatherData";
import { toGameSnapshot } from "../src/entities/state/GameSnapshot";
import { createBlankGameState, type GameState } from "../src/entities/state/GameState";
import { challenge, game, stage } from "./data/GameBuilders";

const env: RuleEnvironment = { gameId: "g", expressions: new Map() };
const SCOPE = "challenge:s1:c1:challenge-in-progress";

/** A game playing stage s1, whose stages overview and challenge c1 declare the given weather, and c1 has the rules. */
const playing = (overview?: GameWeatherData[], declared?: GameWeatherData[], rules: GameRule[] = []): GameState => {
  const data = game(["game-overview-stages"], [stage("s1", [challenge("c1")], { showOverview: true })]);
  Object.assign(data.scenes[0], { weather: overview });
  Object.assign(data.stages[0].challenges[0].scenes[0], { weather: declared });
  data.stages[0].challenges[0].scenes[0].component.rules = rules;
  const state = createBlankGameState(data);
  return { ...state, current: { ...state.current, stageId: "s1" } };
};

/** A game whose challenge's start rule does the actions. */
const doing = (declared: GameWeatherData[] | undefined, ...actions: GameAction[]) =>
  playing(undefined, declared, [{ on: { start: true }, do: actions }]);

const start = (state: GameState) => fireRules(env, state, SCOPE, () => NO_EVENT);

/** The game's weather as scenes resolve it for rendering. */
const resolved = (state: GameState) => {
  const { overviewRenderData, stageRenderData, challengesRenderData } = getLayeredRenderData(state, {}, "g");
  const scenes = [overviewRenderData, stageRenderData, ...(challengesRenderData ?? [])];
  return resolveWeather(
    scenes.filter((scene) => scene !== undefined),
    state.session.weather,
  );
};

const levels = (state: GameState) => toGameSnapshot("g", state).weather;

const rain = (intensity: number | string, extra: Partial<GameWeatherData> = {}): GameWeatherData => ({
  type: "rain",
  intensity,
  ...extra,
});

describe("declared weather", () => {
  it("resolves with the default fade, and drops intensity 0", () => {
    const state = playing(undefined, [rain(0.5), { type: "snow", intensity: 0 }]);
    expect([...resolved(state)]).toEqual([["rain", { intensity: 0.5, extent: undefined, fadeMs: 2000 }]]);
  });

  it("takes each type from the narrowest scene", () => {
    const state = playing([rain(0.2), { type: "dark", intensity: 0.7 }], [rain(0.9, { fadeMs: 100 })]);
    const weather = resolved(state);
    expect(weather.get("rain")).toMatchObject({ intensity: 0.9, fadeMs: 100 });
    expect(weather.get("dark")?.intensity).toBe(0.7);
  });
});

describe("the weather actions", () => {
  it("startWeather adds weather, and starting it again updates it", () => {
    const state = start(doing(undefined, { startWeather: rain(0.3) }, { startWeather: rain(0.6, { fadeMs: 50 }) }));
    expect(resolved(state).get("rain")).toMatchObject({ intensity: 0.6, fadeMs: 50 });
  });

  it("stopWeather removes weather, declared or started, by type or with a fade", () => {
    const declared = [rain(0.5), { type: "snow" as const, intensity: 0.5 }];
    const state = start(doing(declared, { stopWeather: "rain" }, { stopWeather: { type: "snow", fadeMs: 10 } }));
    expect(resolved(state).size).toBe(0);
    const restarted = start(doing(declared, { stopWeather: "rain" }, { startWeather: rain(0.1) }));
    expect(resolved(restarted).get("rain")?.intensity).toBe(0.1);
  });

  it("keeps stopped and cleared weather on screen at 0, to fade away over the action's time", () => {
    const declared = [rain(0.5), { type: "snow" as const, intensity: 0.5 }];
    const stopped = shownWeather(start(doing(declared, { stopWeather: { type: "snow", fadeMs: 10 } })));
    expect(stopped.get("snow")).toEqual({ intensity: 0, fadeMs: 10 });
    expect(stopped.get("rain")?.intensity).toBe(0.5);
    const cleared = shownWeather(start(doing(declared, { clearWeather: { fadeMs: 5 } })));
    expect(cleared.get("rain")).toEqual({ intensity: 0, fadeMs: 5 });
  });

  it("clearWeather empties all weather, declared or started, and later starts still count", () => {
    const declared = [rain(0.5), { type: "snow" as const, intensity: 0.5 }];
    expect(resolved(start(doing(declared, { startWeather: rain(1) }, { clearWeather: true }))).size).toBe(0);
    const after = start(doing(declared, { clearWeather: { fadeMs: 5 } }, { startWeather: rain(0.4) }));
    expect([...resolved(after).keys()]).toEqual(["rain"]);
  });

  it("lasts only until the scene starts again", () => {
    const state = start(doing([rain(0.5)], { clearWeather: true }));
    const restarted = { ...state, session: { ...state.session, sceneRuns: { [SCOPE]: 99 } } };
    expect(resolved(restarted).get("rain")?.intensity).toBe(0.5);
  });

  it("works out an expression intensity, and clamps it", () => {
    const state = { ...doing(undefined, { startWeather: rain("state.n / 10") }), sceneStates: { [SCOPE]: { n: 4 } } };
    expect(resolved(start(state)).get("rain")?.intensity).toBe(0.4);
    const high = { ...state, sceneStates: { [SCOPE]: { n: 40 } } };
    expect(resolved(start(high)).get("rain")?.intensity).toBe(1);
    const low = { ...state, sceneStates: { [SCOPE]: { n: -4 } } };
    expect(resolved(start(low)).size).toBe(0);
  });

  it("logs an intensity that isn't a number, and starts nothing", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(resolved(start(doing(undefined, { startWeather: rain('"loud"') }))).size).toBe(0);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("must be a number from 0 to 1"));
    error.mockRestore();
  });
});

describe("game.weather", () => {
  it("has every type, 0 when off, and the intensity when on", () => {
    expect(levels(playing())).toEqual({ dark: 0, rain: 0, snow: 0, fog: 0, smoke: 0, stormy: 0, sparks: 0 });
    expect(levels(playing(undefined, [rain(0.6)])).rain).toBe(0.6);
    expect(levels(playing([rain(0.2)])).rain).toBe(0.2);
  });

  it("fires a when rule on it", () => {
    const when: GameRule = { on: { when: "game.weather.rain > 0.5" }, do: [{ set: { fired: "1" } }] };
    const fired = (state: GameState) => runWhens(env, state, new Map()).state.sceneStates[SCOPE]?.fired;
    expect(fired(playing(undefined, [rain(0.3)], [when]))).toBeUndefined();
    expect(fired(playing(undefined, [rain(0.8)], [when]))).toBe(1);
    const started = start(
      playing(undefined, undefined, [{ on: { start: true }, do: [{ startWeather: rain(0.8) }] }, when]),
    );
    expect(fired(started)).toBe(1);
  });
});

describe("loading weather", () => {
  const problemOf = (declared: GameWeatherData[] | undefined, ...actions: GameAction[]) => {
    const state = doing(declared, ...actions);
    return () => compileGameRules(state.gameData);
  };
  const WHERE = "stages[0] (s1) › challenges[0] (c1) › scenes[0] (challenge-in-progress)";

  it("accepts good weather", () => {
    const extent = { left: "left-wall", right: 3, rear: "horizon", front: "fill" } as const;
    expect(problemOf([rain(0.5, { extent })], { startWeather: rain("state.n"), stopWeather: "rain" })).not.toThrow();
  });

  it.each([
    [{ startWeather: { type: "hail", intensity: 1 } }, 'there is no weather "hail"'],
    [{ startWeather: rain(1.5) }, "intensity must be between 0 and 1"],
    [{ startWeather: rain(-0.1) }, "intensity must be between 0 and 1"],
    [{ startWeather: { type: "rain", intensity: 1, extent: { left: "rear-wall" } } }, "extent.left must be"],
    [{ startWeather: { type: "rain", intensity: 1, extent: { front: "horizon" } } }, "extent.front must be"],
    [{ startWeather: rain(1, { fadeMs: -1 }) }, "a duration can't be negative"],
    [{ stopWeather: "hail" }, 'there is no weather "hail"'],
    [{ stopWeather: { type: "hail" } }, 'there is no weather "hail"'],
    [{ clearWeather: { fadeMs: -1 } }, "a duration can't be negative"],
  ] as [object, string][])("rejects %j", (action, message) => {
    expect(problemOf(undefined, action as GameAction)).toThrow(`${WHERE} › rules[0].do[0]: ${message}`);
  });

  it("rejects bad declared weather", () => {
    expect(problemOf([rain(2)])).toThrow(`${WHERE} › weather[0]: intensity must be between 0 and 1`);
    expect(problemOf([rain("state.n")])).toThrow("weather[0]: a scene's weather needs a number");
    expect(problemOf([rain(1), { type: "snow", intensity: 1 }, rain(0.5)])).toThrow(
      `${WHERE} › weather[2]: "rain" is declared twice`,
    );
  });
});
