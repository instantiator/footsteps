import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useGameRules } from "../src/components/core/GameRulesHook";
import { completeChallenge, startSceneRuns } from "../src/components/core/logic/GameStateUtils";
import { renderedMark, TEMPLATE_RENDERED_EVENT, type SceneDomEvent } from "../src/components/core/logic/TemplateUtils";
import type { GameData } from "../src/entities/data/GameData";
import type { GameSceneComponentBase, GameRule } from "../src/entities/data/scenes/GameSceneData";
import { useGameState } from "../src/providers/GameStateHook";
import { challenge, game, stage } from "./data/GameBuilders";
import GameProviders from "./helpers/GameProviders";
import { noKeyPoints } from "../src/vision/VisionTypes";

const TITLE = "overview:game-overview-title";
const STAGES = "overview:game-overview-stages";
const SHARED = "stage:s1:shared";
const C1 = "challenge:s1:c1:challenge-in-progress";

/** A game with a title, a stages overview, and stage s1 (a shared scene and challenges c1, c2, one at a time). */
const rulesGame = (components: Record<string, Partial<GameSceneComponentBase>> = {}): GameData => {
  const data = game(
    ["game-overview-title", "game-overview-stages"],
    [stage("s1", [challenge("c1"), challenge("c2")], { scenes: [{ purpose: "shared", component: scrollWith() }] })],
  );
  const componentFor: Record<string, GameSceneComponentBase> = {
    [TITLE]: data.scenes[0].component,
    [STAGES]: data.scenes[1].component,
    [SHARED]: data.stages[0].scenes![0].component,
    [C1]: data.stages[0].challenges[0].scenes[0].component,
  };
  for (const [scope, extra] of Object.entries(components)) Object.assign(componentFor[scope], extra);
  data.modules = { avatar: { mode: "camera", fallback: "mouse" } };
  return data;
};
const scrollWith = () => ({ type: "scroll" as const, contents: [], data: {} });

/** Renders the rules hook in a game, with the game state to read and change. */
const renderRules = (data: GameData) => {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <GameProviders repository={{ games: { g: data } }} gameId="g">
      {children}
    </GameProviders>
  );
  const { result } = renderHook(() => ({ ...useGameRules(), ...useGameState() }), { wrapper });
  const set = (change: (state: ReturnType<typeof useGameState>["gameState"]) => typeof state) =>
    act(() => result.current.setGameState(change));
  const go = (overviewScene: "game-overview-title" | "game-overview-stages", stageId: string | null = null) =>
    set((state) => ({ ...state, current: { overviewScene, stageId } }));
  return {
    hook: () => result.current,
    state: () => result.current.gameState,
    sceneState: (scope: string) => result.current.gameState.sceneStates[scope],
    send: (scope: string, event: SceneDomEvent) => act(() => result.current.onSceneEvent(scope, event)),
    set,
    go,
  };
};

/** A template container with a door (holding a knob) and a window, for DOM events. */
const template = () => {
  const root = document.createElement("div");
  root.innerHTML = '<div id="door" class="door"><span id="knob"></span></div><div id="window"></div>';
  document.body.append(root);
  const el = (id: string) => root.querySelector(`#${id}`)!;
  return { root, el };
};

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const count = (key = "n"): GameRule => ({ on: { start: true }, do: [{ set: { [key]: `state.${key} + 1` } }] });

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

describe("useGameRules", () => {
  describe("template events", () => {
    const clickRules: GameRule[] = [
      {
        on: { interact: ["click", "hand-enter"], target: ".door" },
        do: [{ set: { opened: "event.id", by: "event.interaction" } }],
      },
      { on: { interact: "hand-enter", target: "#window" }, do: [{ set: { waved: "true" } }] },
      { on: { animationEnd: "pop", target: "#door" }, do: [{ set: { popped: "true" } }] },
      { on: { transitionEnd: "left", target: "#door" }, do: [{ set: { slid: "true" } }] },
    ];

    it("fires click rules whose selector matches the clicked element or an ancestor", () => {
      const rules = renderRules(rulesGame({ [TITLE]: { rules: clickRules } }));
      const { root, el } = template();
      rules.send(TITLE, { kind: "click", target: el("knob"), root });
      expect(rules.sceneState(TITLE)).toEqual({ opened: "door", by: "click" });
    });

    it("ignores a click no rule accepts, and an element only the camera can trigger", () => {
      const rules = renderRules(rulesGame({ [STAGES]: { rules: clickRules } }));
      rules.go("game-overview-stages");
      const { root, el } = template();
      rules.send(STAGES, { kind: "click", target: el("window"), root });
      expect(rules.sceneState(STAGES)).toBeUndefined();
      expect(rules.state().current.overviewScene).toBe("game-overview-stages");
    });

    it("fires animation and transition end rules only for the named animation or property", () => {
      const rules = renderRules(rulesGame({ [TITLE]: { rules: clickRules } }));
      const { root, el } = template();
      rules.send(TITLE, { kind: "animationEnd", name: "fall", target: el("door"), root });
      rules.send(TITLE, { kind: "transitionEnd", name: "top", target: el("door"), root });
      expect(rules.sceneState(TITLE)).toBeUndefined();
      rules.send(TITLE, { kind: "animationEnd", name: "pop", target: el("door"), root });
      rules.send(TITLE, { kind: "transitionEnd", name: "left", target: el("door"), root });
      expect(rules.sceneState(TITLE)).toEqual({ popped: true, slid: true });
    });

    it("moves on from the title screen on a click that no rule takes", () => {
      const rules = renderRules(rulesGame());
      const { root, el } = template();
      rules.send(TITLE, { kind: "click", target: el("window"), root });
      expect(rules.state().current.overviewScene).toBe("game-overview-stages");
    });

    it("ignores events from a scene that isn't shown", () => {
      const rules = renderRules(rulesGame({ [STAGES]: { rules: clickRules } }));
      const { root, el } = template();
      rules.send(STAGES, { kind: "click", target: el("door"), root });
      expect(rules.sceneState(STAGES)).toBeUndefined();
    });
  });

  describe("mouse-enter and mouse-exit", () => {
    const hoverRules: GameRule[] = [
      {
        on: { interact: "mouse-enter", target: ".door" },
        do: [{ set: { entered: "state.entered + 1", how: "event.interaction" } }],
      },
      { on: { interact: "mouse-exit", target: ".door" }, do: [{ set: { left: "state.left + 1" } }] },
    ];
    const hovering = () => {
      const rules = renderRules(rulesGame({ [TITLE]: { rules: hoverRules, initialState: { entered: 0, left: 0 } } }));
      return { rules, ...template() };
    };

    it("fires mouse-enter when the mouse comes onto a matching element from outside it", () => {
      const { rules, root, el } = hovering();
      rules.send(TITLE, { kind: "mouseOver", target: el("knob"), root, related: el("window") });
      expect(rules.sceneState(TITLE)).toEqual({ entered: 1, left: 0, how: "mouse-enter" });
    });

    it("doesn't fire while the mouse moves between an element's own parts", () => {
      const { rules, root, el } = hovering();
      rules.send(TITLE, { kind: "mouseOver", target: el("knob"), root, related: el("door") });
      rules.send(TITLE, { kind: "mouseOut", target: el("knob"), root, related: el("door") });
      expect(rules.sceneState(TITLE)).toBeUndefined();
    });

    it("fires mouse-exit when the mouse leaves a matching element, including out of the page", () => {
      const { rules, root, el } = hovering();
      rules.send(TITLE, { kind: "mouseOut", target: el("door"), root, related: el("window") });
      rules.send(TITLE, { kind: "mouseOut", target: el("knob"), root, related: null });
      expect(rules.sceneState(TITLE)).toEqual({ entered: 0, left: 2 });
    });

    it("doesn't count a click as entering, or entering as a click", () => {
      const rules = renderRules(rulesGame({ [TITLE]: { rules: hoverRules, initialState: { entered: 0, left: 0 } } }));
      const { root, el } = template();
      rules.send(TITLE, { kind: "click", target: el("door"), root });
      expect(rules.sceneState(TITLE)).toBeUndefined();
    });
  });

  describe("holding the mouse over an element (holdMs)", () => {
    const holdRule: GameRule[] = [
      { on: { interact: "mouse-enter", target: ".door", holdMs: 1000 }, do: [{ set: { held: "state.held + 1" } }] },
    ];
    const holding = () => {
      const rules = renderRules(rulesGame({ [TITLE]: { rules: holdRule, initialState: { held: 0 } } }));
      return { rules, ...template() };
    };

    it("fires once the mouse has stayed over the element for the time, and not before", () => {
      const { rules, root, el } = holding();
      rules.send(TITLE, { kind: "mouseOver", target: el("door"), root, related: el("window") });
      advance(999);
      expect(rules.sceneState(TITLE)).toBeUndefined();
      advance(1);
      expect(rules.sceneState(TITLE)).toEqual({ held: 1 });
    });

    it("doesn't fire if the mouse leaves first, but keeps waiting while it moves between the element's parts", () => {
      const { rules, root, el } = holding();
      rules.send(TITLE, { kind: "mouseOver", target: el("door"), root, related: el("window") });
      rules.send(TITLE, { kind: "mouseOut", target: el("door"), root, related: el("knob") });
      advance(500);
      rules.send(TITLE, { kind: "mouseOut", target: el("knob"), root, related: el("window") });
      advance(5000);
      expect(rules.sceneState(TITLE)).toBeUndefined();
    });

    it("doesn't fire once the scene is hidden", () => {
      const { rules, root, el } = holding();
      rules.send(TITLE, { kind: "mouseOver", target: el("door"), root, related: el("window") });
      rules.go("game-overview-stages");
      rules.go("game-overview-title");
      advance(5000);
      expect(rules.sceneState(TITLE)).toBeUndefined();
    });
  });

  describe("when held for a while (forMs)", () => {
    const heldRule: GameRule = { on: { when: "state.ready", forMs: 1000 }, do: [{ set: { done: "state.done + 1" } }] };
    const waiting = (initialState = { ready: false, done: 0 }) => {
      const rules = renderRules(rulesGame({ [TITLE]: { rules: [heldRule], initialState } }));
      const ready = (value: boolean) =>
        rules.set((state) => ({
          ...state,
          sceneStates: {
            ...state.sceneStates,
            [TITLE]: { ...initialState, ...state.sceneStates[TITLE], ready: value },
          },
        }));
      const done = () => (rules.sceneState(TITLE) as { done?: number } | undefined)?.done ?? 0;
      return { rules, ready, done };
    };

    it("fires once the expression has stayed true for the time, and not before", () => {
      const { ready, done } = waiting();
      ready(true);
      advance(999);
      expect(done()).toBe(0);
      advance(1);
      expect(done()).toBe(1);
      advance(5000);
      expect(done()).toBe(1);
    });

    it("doesn't fire if the expression turns false first, and counts again from turning true", () => {
      const { ready, done } = waiting();
      ready(true);
      advance(600);
      ready(false);
      advance(600);
      expect(done()).toBe(0);
      ready(true);
      advance(999);
      expect(done()).toBe(0);
      advance(1);
      expect(done()).toBe(1);
    });

    it("doesn't fire once the scene is hidden", () => {
      const { rules, ready, done } = waiting();
      ready(true);
      rules.go("game-overview-stages");
      advance(5000);
      rules.go("game-overview-title");
      expect(done()).toBe(0);
    });

    it("counts an expression already true when the scene is shown from then, firing once", () => {
      const { done } = waiting({ ready: true, done: 0 });
      advance(999);
      expect(done()).toBe(0);
      advance(5000);
      expect(done()).toBe(1);
    });
  });

  describe("start", () => {
    it("fires once each time the scene is shown, keeping state while hidden", () => {
      const rules = renderRules(rulesGame({ [STAGES]: { rules: [count()], initialState: { n: 0 } } }));
      rules.go("game-overview-stages");
      expect(rules.sceneState(STAGES)).toEqual({ n: 1 });
      rules.set((state) => ({ ...state, sceneStates: { ...state.sceneStates, other: {} } }));
      expect(rules.sceneState(STAGES)).toEqual({ n: 1 });
      rules.go("game-overview-title");
      rules.go("game-overview-stages");
      expect(rules.sceneState(STAGES)).toEqual({ n: 2 });
    });

    it("starts from initialState each time a scene with resetStateOnShow is shown", () => {
      const rules = renderRules(
        rulesGame({ [STAGES]: { rules: [count()], initialState: { n: 0 }, resetStateOnShow: true } }),
      );
      rules.go("game-overview-stages");
      rules.go("game-overview-title");
      rules.go("game-overview-stages");
      expect(rules.sceneState(STAGES)).toEqual({ n: 1 });
    });

    it("waits for a template scene's templates to render, then fires once and starts its timers from there", () => {
      const { root } = template();
      root.dataset.sceneScope = TITLE;
      const later: GameRule = { on: { after: 100 }, do: [{ set: { later: "true" } }] };
      const rules = renderRules(
        rulesGame({ [TITLE]: { type: "template", rules: [count(), later], initialState: { n: 0, later: false } } }),
      );
      advance(5000);
      expect(rules.sceneState(TITLE)).toBeUndefined();

      root.dataset.rendered = renderedMark(TITLE, rules.state().session.sceneRuns[TITLE] ?? 0);
      act(() => root.dispatchEvent(new Event(TEMPLATE_RENDERED_EVENT, { bubbles: true })));
      advance(99);
      expect(rules.sceneState(TITLE)).toEqual({ n: 1, later: false });
      advance(1);
      expect(rules.sceneState(TITLE)).toEqual({ n: 1, later: true });
    });
  });

  describe("reset scenes", () => {
    it("run their own rules first, and start their parent's when they finish", () => {
      const data = rulesGame({ [STAGES]: { rules: [count()], initialState: { n: 0 } } });
      data.scenes[1].resetScene = {
        component: { ...scrollWith(), rules: [{ on: { after: 1000 }, do: [{ finishReset: true }] }] },
      };
      const rules = renderRules(data);
      rules.go("game-overview-stages");
      advance(999);
      expect(rules.sceneState(STAGES)).toBeUndefined();

      advance(1);
      expect(rules.state().session.finishedResets).toEqual([`${STAGES}/reset`]);
      expect(rules.sceneState(STAGES)).toEqual({ n: 1 });
    });
  });

  describe("timers", () => {
    const tick = (trigger: GameRule["on"]): GameRule => ({ on: trigger, do: [{ set: { n: "state.n + 1" } }] });

    it("fires an after rule once, after the delay", () => {
      const rules = renderRules(rulesGame({ [TITLE]: { rules: [tick({ after: 1000 })], initialState: { n: 0 } } }));
      advance(999);
      expect(rules.sceneState(TITLE)).toBeUndefined();
      advance(1);
      expect(rules.sceneState(TITLE)).toEqual({ n: 1 });
      advance(5000);
      expect(rules.sceneState(TITLE)).toEqual({ n: 1 });
    });

    it("doesn't fire an after rule once its scene is hidden", () => {
      const rules = renderRules(rulesGame({ [TITLE]: { rules: [tick({ after: 1000 })], initialState: { n: 0 } } }));
      advance(500);
      rules.go("game-overview-stages");
      advance(5000);
      expect(rules.sceneState(TITLE)).toBeUndefined();
    });

    it("repeats an every rule, re-reading an expression duration each time, until hidden", () => {
      const speedUp: GameRule = { on: { every: "state.ms" }, do: [{ set: { n: "state.n + 1", ms: "state.ms / 2" } }] };
      const rules = renderRules(rulesGame({ [TITLE]: { rules: [speedUp], initialState: { n: 0, ms: 1000 } } }));
      advance(1000);
      expect(rules.sceneState(TITLE)).toEqual({ n: 1, ms: 500 });
      advance(500);
      expect(rules.sceneState(TITLE)).toEqual({ n: 2, ms: 250 });
      rules.go("game-overview-stages");
      advance(5000);
      expect(rules.sceneState(TITLE)).toEqual({ n: 2, ms: 250 });
    });

    describe("players", () => {
      it("gives expressions the number of the player who fired a rule, and 0 otherwise", () => {
        const rules = renderRules(
          rulesGame({
            [TITLE]: {
              rules: [
                { on: { interact: ["hand-enter"], target: "#a" }, do: [{ set: { by: "event.player" } }] },
                { on: { start: true }, do: [{ set: { first: "event.player" } }] },
              ],
              initialState: {},
            },
          }),
        );
        expect(rules.sceneState(TITLE)).toEqual({ first: 0 });
        const element = document.createElement("div");
        act(() =>
          rules
            .hook()
            .onPlayerInteraction({ scope: TITLE, ruleIndex: 0, element, interaction: "hand-enter", player: 2 }),
        );
        expect(rules.sceneState(TITLE)).toEqual({ first: 0, by: 2 });
      });

      it("fires a when rule on the player counts, and doesn't save them", () => {
        const removedAll: GameRule = {
          on: { when: "game.players.active == 0 and game.players.removed > 0" },
          do: [{ set: { over: "true" } }],
        };
        const rules = renderRules(rulesGame({ [TITLE]: { rules: [removedAll], initialState: {} } }));
        const person = {
          id: 1,
          mask: new Uint8Array(1),
          keyPoints: noKeyPoints(),
          scale: 1,
        };
        const frame = { width: 1, height: 1, timestamp: 0, people: [person] };
        const { players } = rules.hook();
        let id = 0;
        act(() => {
          id = players.update(frame).interactive.people[0].id;
        });
        expect(rules.state().session.players).toEqual({ active: 1, removed: 0, frozen: 0 });
        expect(rules.sceneState(TITLE)).toBeUndefined();
        act(() => {
          players.startLeaving(id, TITLE);
          players.finishLeaving(id);
        });
        expect(rules.state().session.players).toEqual({ active: 0, removed: 1, frozen: 0 });
        expect(rules.sceneState(TITLE)).toEqual({ over: true });
      });

      it("fires a when rule on players' positions, set together in one change", () => {
        const atTheFront: GameRule = {
          // Guarded as a game must be: until both players are in view, their positions don't exist
          on: {
            when: "exists(game.players.1) and exists(game.players.2) and game.players.1.y > 80 and game.players.2.x < 20",
          },
          do: [{ set: { ready: "game.players.1.x" } }],
        };
        const rules = renderRules(rulesGame({ [TITLE]: { rules: [atTheFront], initialState: {} } }));
        act(() =>
          rules.hook().onPlayerPositions({
            1: { x: 42.5, y: 82.5 },
            2: { x: 12.5, y: 50 },
          }),
        );
        expect(rules.state().session.playerPositions[1]).toEqual({ x: 42.5, y: 82.5 });
        expect(rules.sceneState(TITLE)).toEqual({ ready: 42.5 });
      });
    });

    describe("delayed actions", () => {
      const delayed = (delayMs: number): GameRule => ({
        on: { start: true },
        do: [{ set: { n: "state.n + 1" }, delayMs }],
      });

      it("runs once, after its delay, and empties the queue", () => {
        const rules = renderRules(rulesGame({ [TITLE]: { rules: [delayed(500)], initialState: { n: 0 } } }));
        advance(499);
        expect(rules.sceneState(TITLE)).toBeUndefined();
        advance(1);
        expect(rules.sceneState(TITLE)).toEqual({ n: 1 });
        advance(5000);
        expect(rules.sceneState(TITLE)).toEqual({ n: 1 });
        expect(rules.state().session.delayedActions).toEqual([]);
      });

      it("is cancelled by the scene closing", () => {
        const rules = renderRules(rulesGame({ [TITLE]: { rules: [delayed(500)], initialState: { n: 0 } } }));
        rules.go("game-overview-stages");
        advance(5000);
        expect(rules.sceneState(TITLE)).toBeUndefined();
      });

      it("is cancelled by the scene resetting", () => {
        const rules = renderRules(rulesGame({ [TITLE]: { rules: [delayed(500)], initialState: { n: 0 } } }));
        rules.set((state) => startSceneRuns(state, [TITLE]));
        // The reset fires the `start` rule again, which waits afresh: the first one's 500 ms mustn't count
        advance(250);
        rules.set((state) => startSceneRuns(state, [TITLE]));
        advance(499);
        expect(rules.sceneState(TITLE)).toBeUndefined();
        advance(1);
        expect(rules.sceneState(TITLE)).toEqual({ n: 1 });
      });
    });

    describe("when the scene resets", () => {
      const resetOn = (trigger: GameRule["on"]): GameRule => ({ on: trigger, do: [{ resetState: true }] });
      const STAGE_STATE = { n: 0 };

      it("restarts its every and after timers, from its initial state", () => {
        const rules = renderRules(
          rulesGame({
            [TITLE]: {
              rules: [
                tick({ after: 1000 }),
                { on: { every: 700 }, do: [{ set: { m: "state.m + 1" } }] },
                resetOn({ after: 600 }),
              ],
              initialState: { ...STAGE_STATE, m: 0 },
            },
          }),
        );
        advance(600); // the reset starts every timer again; the first `after` would have fired 400 ms on
        advance(400);
        expect(rules.sceneState(TITLE)).toBeUndefined();
        advance(300); // 700 ms after the reset
        expect(rules.sceneState(TITLE)).toEqual({ n: 0, m: 1 });
      });

      it("fires its start rules again", () => {
        const rules = renderRules(
          rulesGame({ [TITLE]: { rules: [count(), resetOn({ after: 100 })], initialState: { n: 0 } } }),
        );
        expect(rules.sceneState(TITLE)).toEqual({ n: 1 });
        advance(100);
        expect(rules.sceneState(TITLE)).toEqual({ n: 1 });
      });

      it("cancels a forMs wait, and starts one afresh for an expression already true after it", () => {
        const rules = renderRules(
          rulesGame({
            [TITLE]: {
              rules: [{ on: { when: "state.go", forMs: 1000 }, do: [{ set: { done: "true" } }] }],
              initialState: { go: false },
            },
          }),
        );
        rules.set((state) => ({ ...state, sceneStates: { [TITLE]: { go: true } } }));
        advance(600);
        rules.set((state) => startSceneRuns(state, [TITLE]));
        advance(999);
        expect(rules.sceneState(TITLE)).toEqual({ go: true });
        advance(1);
        expect(rules.sceneState(TITLE)).toEqual({ go: true, done: true });
      });

      it("stops and logs a scene that keeps resetting itself through other rules", () => {
        const error = vi.spyOn(console, "error").mockImplementation(() => {});
        const rules = renderRules(
          rulesGame({
            [TITLE]: {
              rules: [
                { on: { start: true }, do: [{ set: { n: "1" } }] },
                { on: { when: "state.n == 1" }, do: [{ resetState: true }] },
              ],
              initialState: { n: 0 },
            },
          }),
        );
        advance(1000);
        expect(error).toHaveBeenCalledWith(expect.stringContaining(`${TITLE}: stopped`));
        expect(rules.state().session.sceneRuns[TITLE]).toBeLessThan(20);
      });
    });

    it("keeps a stage scene's timer running while its challenges move on", () => {
      const rules = renderRules(rulesGame({ [SHARED]: { rules: [tick({ after: 1000 })], initialState: { n: 0 } } }));
      rules.go("game-overview-stages", "s1");
      advance(600);
      rules.set((state) => completeChallenge(state, "s1", "c1"));
      advance(400);
      expect(rules.sceneState(SHARED)).toEqual({ n: 1 });
    });

    it("logs and skips a duration that isn't a number", () => {
      const error = vi.spyOn(console, "error").mockImplementation(() => {});
      renderRules(rulesGame({ [TITLE]: { rules: [tick({ every: '"soon"' })], initialState: { n: 0 } } }));
      expect(error).toHaveBeenCalledWith(expect.stringContaining(`${TITLE} › rules[0].on`));
    });
  });

  describe("when", () => {
    it("fires after a change makes it true, and completes the challenge", () => {
      const rules = renderRules(
        rulesGame({
          [C1]: {
            initialState: { score: 0 },
            rules: [{ on: { when: "state.score >= 2" }, do: [{ completeChallenge: true }] }],
          },
        }),
      );
      rules.go("game-overview-stages", "s1");
      const score = (value: number) =>
        rules.set((state) => ({ ...state, sceneStates: { ...state.sceneStates, [C1]: { score: value } } }));
      score(1);
      expect(rules.state().stages[0].challengeStates[0].succeeded).toBe(false);
      score(2);
      expect(rules.state().stages[0].challengeStates[0].succeeded).toBe(true);
    });
  });

  describe("selector check", () => {
    it("warns about a selector that matches nothing in the scene, once its templates have rendered", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const { root } = template();
      root.dataset.sceneScope = TITLE;
      const rules = renderRules(
        rulesGame({ [TITLE]: { rules: [{ on: { interact: "click", target: "#nowhere" }, do: [] }] } }),
      );
      advance(0);
      expect(warn).not.toHaveBeenCalled();
      root.dataset.rendered = renderedMark(TITLE, rules.state().session.sceneRuns[TITLE] ?? 0);
      act(() => root.dispatchEvent(new Event(TEMPLATE_RENDERED_EVENT, { bubbles: true })));
      expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('"#nowhere" matches nothing'));
    });
  });
});
