import { afterEach, describe, expect, it } from "vitest";
import { applyShowResets, fireRules, NO_EVENT, type RuleEnvironment } from "../src/components/core/logic/GameRuleUtils";
import { compileGameRules } from "../src/components/core/logic/GameRuleCompile";
import { resolveNamedResets } from "../src/components/core/logic/NamedResets";
import { getSceneKey, getLayeredRenderData, getShownScenes } from "../src/components/core/logic/RenderDataUtils";
import type { GameData } from "../src/entities/data/GameData";
import type { GameResetScene, GameRule } from "../src/entities/data/scenes/GameSceneData";
import type { GameTrigger } from "../src/entities/data/scenes/GameTriggerData";
import { createBlankGameState, type GameState } from "../src/entities/state/GameState";
import { clearGameState, loadGameState, saveGameState } from "../src/entities/state/GameStateStorage";
import { challenge, game, scroll, stage } from "./data/GameBuilders";

const ENV: RuleEnvironment = { gameId: "reset-test", expressions: new Map() };

/** The challenge scene, and its reset scenes. */
const CHALLENGE = "challenge:s1:c1:challenge-in-progress";
const RESET = `${CHALLENGE}/reset`;
const INNER_RESET = `${RESET}/reset`;

/** A rule that finishes its reset scene when it starts. */
const FINISH: GameRule = { on: { start: true }, do: [{ finishReset: true }] };

/** Fires a scene's `start` rules. */
const start = (state: GameState, scope: string): GameState =>
  fireRules(ENV, state, scope, (trigger: GameTrigger) => ("start" in trigger ? NO_EVENT : undefined));

/** A reset scene with the given marker, which finishes when it starts. */
const resetScene = (marker: string, extra: Partial<GameResetScene> = {}): GameResetScene => ({
  component: { ...scroll(marker), rules: [FINISH] },
  ...extra,
});

/** A game whose one challenge has a reset scene, and the given rules. */
const gameWithReset = (reset: GameResetScene, challengeRules: GameRule[] = []): GameData => {
  const data = game(["game-overview-stages"], [stage("s1", [challenge("c1")])]);
  const scene = data.stages[0].challenges[0].scenes[0];
  scene.component.rules = challengeRules;
  scene.resetScene = reset;
  return data;
};

const OVERVIEW = { stageId: null, overviewScene: "game-overview-stages" } as const;
const IN_STAGE = { stageId: "s1", overviewScene: "game-overview-stages" } as const;

/** The game, playing its stage. */
const playing = (data: GameData): GameState => ({ ...createBlankGameState(data), current: IN_STAGE });

/** The scope of the challenge layer's scene. */
const shownScope = (state: GameState) => getShownScenes(state).map(({ scope }) => scope);

describe("reset scenes", () => {
  afterEach(() => clearGameState("reset-test"));

  it("are all skipped while the session skips them, nested ones too, and show again once it doesn't", () => {
    const state = playing(gameWithReset(resetScene("outer", { resetScene: resetScene("inner") })));
    expect(shownScope(state)).toEqual([INNER_RESET]);
    const skipping = { ...state, session: { ...state.session, skipResets: true } };
    expect(shownScope(skipping)).toEqual([CHALLENGE]);
    expect(getShownScenes(skipping)[0].isReset).toBe(false);
    expect(shownScope({ ...skipping, session: { ...skipping.session, skipResets: false } })).toEqual([INNER_RESET]);
  });

  it("show in their parent's place, as part of its challenge, until a rule finishes them", () => {
    const state = playing(gameWithReset(resetScene("get-ready")));

    expect(getShownScenes(state)).toEqual([
      expect.objectContaining({ scope: RESET, stageId: "s1", challengeId: "c1", isReset: true }),
    ]);
    const [render] = getLayeredRenderData(state, {}, "reset-test").challengesRenderData!;
    expect(render.scope).toBe(RESET);
    expect(render.component.data).toEqual({ marker: "get-ready" });

    const finished = start(state, RESET);
    expect(finished.session.finishedResets).toEqual([RESET]);
    expect(shownScope(finished)).toEqual([CHALLENGE]);
  });

  it("keep their parent's rules from running until they finish", () => {
    const started: GameRule = { on: { start: true }, do: [{ set: { started: "true" } }] };
    const state = playing(gameWithReset(resetScene("get-ready"), [started]));

    expect(start(state, CHALLENGE)).toBe(state);
    expect(start(start(state, RESET), CHALLENGE).sceneStates[CHALLENGE]).toEqual({ started: true });
  });

  it("show a reset scene's own reset scene first", () => {
    const state = playing(gameWithReset(resetScene("outer", { resetScene: resetScene("inner") })));

    expect(shownScope(state)).toEqual([INNER_RESET]);
    expect(shownScope(start(state, INNER_RESET))).toEqual([RESET]);
    expect(shownScope(start(start(state, INNER_RESET), RESET))).toEqual([CHALLENGE]);
  });

  it("change the scene key as they finish, so the reveal fades", () => {
    const state = playing(gameWithReset(resetScene("get-ready")));
    const key = (s: GameState) => getSceneKey(getLayeredRenderData(s, {}, "reset-test"));
    expect(key(start(state, RESET))).not.toBe(key(state));
  });

  it("take their parent's avatar settings, with their own over them", () => {
    const data = gameWithReset(resetScene("get-ready", { avatar: { preview: false } }));
    data.stages[0].challenges[0].scenes[0].avatar = { mode: "camera", fallback: "mouse", preview: true };
    const [render] = getLayeredRenderData(playing(data), {}, "reset-test").challengesRenderData!;
    expect(render.avatar).toEqual({ mode: "camera", fallback: "mouse", preview: false });
  });

  it("drop their parent's fallback when they set their own mode", () => {
    const data = gameWithReset(resetScene("get-ready", { avatar: { mode: "camera" } }));
    data.stages[0].challenges[0].scenes[0].avatar = { mode: "camera", fallback: "mouse", preview: false };
    const [render] = getLayeredRenderData(playing(data), {}, "reset-test").challengesRenderData!;
    expect(render.avatar).toEqual({ mode: "camera", preview: false });
  });

  it("take their parent's feet key by key, even when they set their own mode", () => {
    const data = gameWithReset(resetScene("get-ready", { avatar: { mode: "mouse-feet", feet: { color: "red" } } }));
    data.stages[0].challenges[0].scenes[0].avatar = { mode: "camera", feet: { size: 10, color: "blue" } };
    const [render] = getLayeredRenderData(playing(data), {}, "reset-test").challengesRenderData!;
    expect(render.avatar?.feet).toEqual({ size: 10, color: "red" });
  });

  describe("showing again", () => {
    /** Leaves the stage for the overview, and comes back, as the game state provider sees it. */
    const leaveAndReturn = (state: GameState): GameState => {
      const away = applyShowResets(state, { ...state, current: OVERVIEW });
      return applyShowResets(away, { ...away, current: IN_STAGE });
    };

    it("shows once by default, before the parent's first showing", () => {
      const finished = start(playing(gameWithReset(resetScene("get-ready"))), RESET);
      expect(shownScope(leaveAndReturn(finished))).toEqual([CHALLENGE]);
    });

    it("shows before every showing when set to", () => {
      const finished = start(playing(gameWithReset(resetScene("get-ready", { showOn: "every-show" }))), RESET);
      expect(shownScope(leaveAndReturn(finished))).toEqual([RESET]);
    });

    it("shows again when the parent's challenge is reset", () => {
      const reset: GameRule = { on: { start: true }, do: [{ resetChallenge: true }] };
      const finished = start(playing(gameWithReset(resetScene("get-ready"), [reset])), RESET);
      expect(shownScope(start(finished, CHALLENGE))).toEqual([RESET]);
    });

    it("starts from its initial state each time it shows", () => {
      const data = gameWithReset(resetScene("get-ready"));
      const away = { ...createBlankGameState(data), current: OVERVIEW };
      const back = applyShowResets(away, { ...away, current: IN_STAGE, sceneStates: { [RESET]: { ready: true } } });
      expect(back.sceneStates).not.toHaveProperty(RESET);
    });

    it("shows again when a saved game is loaded, as finishing isn't saved", () => {
      const data = gameWithReset(resetScene("get-ready"));
      saveGameState("reset-test", start(playing(data), RESET));
      const loaded = loadGameState("reset-test", data)!;
      expect(loaded.session.finishedResets).toEqual([]);
      expect(shownScope(loaded)).toEqual([RESET]);
    });
  });

  describe("when the game loads", () => {
    it("accepts finishReset on a reset scene, including a nested one", () => {
      expect(() =>
        compileGameRules(gameWithReset(resetScene("outer", { resetScene: resetScene("inner") }))),
      ).not.toThrow();
    });

    it("rejects finishReset anywhere else, naming the scene", () => {
      expect(() => compileGameRules(gameWithReset(resetScene("get-ready"), [FINISH]))).toThrow(
        "challenges[0] (c1) › scenes[0] (challenge-in-progress) › rules[0].do[0]: finishReset can only be used on a reset scene",
      );
    });

    it("names a reset scene's path in its errors", () => {
      const bad: GameResetScene = { component: { ...scroll(), rules: [{ on: { when: "1 +" }, do: [] }] } };
      expect(() => compileGameRules(gameWithReset(bad))).toThrow("› resetScene › rules[0].on.when");
    });
  });
});

describe("named reset scenes", () => {
  /** The game with its challenge's reset scene given by name, and a reset scene of that name. */
  const named = (name: string): GameData => {
    const data = gameWithReset(resetScene("shared"));
    data.resetScenes = { start: resetScene("shared") };
    data.stages[0].challenges[0].scenes[0].resetScene = name;
    return data;
  };

  it("resolves a name to the game's reset scene of that name", () => {
    const resolved = resolveNamedResets(named("start"));
    expect(resolved.stages[0].challenges[0].scenes[0].resetScene).toEqual(resetScene("shared"));
  });

  it("reports a name the game has no reset scene for, when the game loads", () => {
    expect(() => compileGameRules(named("missing"))).toThrow('there is no reset scene "missing" in resetScenes');
    expect(() => compileGameRules(named("start"))).not.toThrow();
  });

  it("leaves an inline reset scene as it is", () => {
    const data = gameWithReset(resetScene("inline"));
    data.resetScenes = { start: resetScene("shared") };
    expect(resolveNamedResets(data).stages[0].challenges[0].scenes[0].resetScene).toEqual(resetScene("inline"));
  });
});
