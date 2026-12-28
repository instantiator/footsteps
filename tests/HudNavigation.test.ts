import { describe, expect, it } from "vitest";
import { enterStage } from "../src/components/core/logic/GameClickUtils";
import { completeChallenge } from "../src/components/core/logic/GameStateUtils";
import {
  answerShown,
  canReset,
  closeStep,
  completeShown,
  currentTarget,
  goTo,
  queueHudEffect,
  resetTo,
  sceneOptions,
  soundResources,
  unsolvedShown,
} from "../src/components/core/logic/HudNavigation";
import { createBlankGameState, type GameState } from "../src/entities/state/GameState";
import { challenge, game, stage } from "./data/GameBuilders";

/** A game with a title and stages overview; its first stage has two challenges, and its second is locked at first. */
const data = game(
  ["game-overview-title", "game-overview-stages"],
  [stage("one", [challenge("a"), challenge("b")]), stage("two", [challenge("c")]), stage("three", [challenge("d")])],
);
const blank = () => createBlankGameState(data);

/** The labels and whether each can be picked, as `label` or `(label)` for a disabled one. */
const labels = (state: GameState) =>
  sceneOptions(state).map(({ label, disabled }) => (disabled ? `(${label})` : label));

describe("sceneOptions", () => {
  it("lists the game's overviews, then each stage followed by its challenges, indented", () => {
    expect(labels(blank())).toEqual([
      "Title: Test Game",
      "Overview: Test Game",
      "Stage 1",
      "\u00a0\u00a0\u00a0\u00a0Challenge 1.1",
      "\u00a0\u00a0\u00a0\u00a0Challenge 1.2",
      "(🔒 Stage 2)",
      "(\u00a0\u00a0\u00a0\u00a0🔒 Challenge 2.1)",
      "(🔒 Stage 3)",
      "(\u00a0\u00a0\u00a0\u00a0🔒 Challenge 3.1)",
    ]);
  });

  it("marks completed stages and challenges, which can still be picked to reset them", () => {
    const solved = completeChallenge(enterStage(blank(), "one")!, "one", "a");
    expect(labels(solved).slice(2, 5)).toEqual([
      "Stage 1",
      "\u00a0\u00a0\u00a0\u00a0✓ Challenge 1.1",
      "\u00a0\u00a0\u00a0\u00a0Challenge 1.2",
    ]);
    const done = completeChallenge(solved, "one", "b");
    expect(labels(done)[2]).toBe("✓ Stage 1");
    expect(labels(done)[5]).toBe("Stage 2");
  });

  it("names stages and challenges by their labels, where they have them", () => {
    const labelled = game(
      ["game-overview-stages"],
      [
        {
          ...stage("rings", [{ ...challenge("collect"), label: "Ring collection" }, challenge("more")]),
          label: "Rings",
        },
      ],
    );
    expect(labels(createBlankGameState(labelled)).slice(1)).toEqual([
      "Stage 1: Rings",
      "\u00a0\u00a0\u00a0\u00a0Challenge 1.1: Ring collection",
      "\u00a0\u00a0\u00a0\u00a0Challenge 1.2",
    ]);
  });

  it("leaves out the overviews a game doesn't have", () => {
    const state = createBlankGameState(game(["game-overview-stages"], [stage("one", [challenge("a")])]));
    expect(labels(state)).toEqual(["Overview: Test Game", "Stage 1", "\u00a0\u00a0\u00a0\u00a0Challenge 1.1"]);
  });
});

describe("goTo", () => {
  it("shows the title or the overview, closing any stage", () => {
    const open = enterStage(blank(), "one")!;
    expect(goTo(open, { kind: "title" })!.current).toEqual({ stageId: null, overviewScene: "game-overview-title" });
    expect(goTo(open, { kind: "overview" })!.current).toEqual({
      stageId: null,
      overviewScene: "game-overview-stages",
    });
  });

  it("opens a stage, or a stage showing a chosen challenge", () => {
    expect(goTo(blank(), { kind: "stage", stageId: "one" })!.current.stageId).toBe("one");
    const focused = goTo(blank(), { kind: "challenge", stageId: "one", challengeId: "b" })!;
    expect(focused.session.focusedChallenge).toEqual({ stageId: "one", challengeId: "b" });
  });

  it("can't reach a locked stage, or a solved challenge", () => {
    expect(goTo(blank(), { kind: "stage", stageId: "two" })).toBeUndefined();
    const solved = completeChallenge(blank(), "one", "a");
    expect(goTo(solved, { kind: "challenge", stageId: "one", challengeId: "a" })).toBeUndefined();
  });

  it("unlocks a locked stage to reach it, or one of its challenges, when locked scenes are allowed", () => {
    const stage = goTo(blank(), { kind: "stage", stageId: "two" }, true)!;
    expect(stage.current.stageId).toBe("two");
    expect(stage.stages[1].availability).toBe("unlocked");
    expect(stage.stages[2].availability).toBe("locked");
    const challenge = goTo(blank(), { kind: "challenge", stageId: "three", challengeId: "d" }, true);
    expect(challenge?.current.stageId).toBe("three");
  });

  it("lets locked stages and their challenges be picked when locked scenes are allowed, still marked", () => {
    const options = sceneOptions(blank(), true);
    expect(options.every((option) => !option.disabled)).toBe(true);
    expect(options.map((option) => option.label)).toContain("🔒 Stage 2");
  });
});

describe("currentTarget", () => {
  it("is the title or the overview while no stage is open", () => {
    expect(currentTarget(blank())).toEqual({ kind: "title" });
    expect(currentTarget(goTo(blank(), { kind: "overview" })!)).toEqual({ kind: "overview" });
  });

  it("is the open stage, or the challenge gone to in it", () => {
    expect(currentTarget(enterStage(blank(), "one")!)).toEqual({ kind: "stage", stageId: "one" });
    const focused = goTo(blank(), { kind: "challenge", stageId: "one", challengeId: "b" })!;
    expect(currentTarget(focused)).toEqual({ kind: "challenge", stageId: "one", challengeId: "b" });
  });

  it("is the stage when the challenge gone to was in another one", () => {
    const focused = goTo(blank(), { kind: "challenge", stageId: "one", challengeId: "b" })!;
    const moved = { ...focused, current: { ...focused.current, stageId: "two" } };
    expect(currentTarget(moved)).toEqual({ kind: "stage", stageId: "two" });
  });
});

describe("canReset and resetTo", () => {
  const a = { kind: "challenge", stageId: "one", challengeId: "a" } as const;
  const one = { kind: "stage", stageId: "one" } as const;

  it("resets a solved challenge, and nothing before it is solved", () => {
    expect(canReset(blank(), a)).toBe(false);
    expect(canReset(blank(), one)).toBe(false);
    const solved = completeChallenge(enterStage(blank(), "one")!, "one", "a");
    expect(canReset(solved, a)).toBe(true);
    const reset = resetTo(solved, a);
    expect(reset.stages[0].challengeStates[0].succeeded).toBe(false);
    expect(canReset(reset, a)).toBe(false);
  });

  it("resets every solved challenge in a stage, but not the overviews", () => {
    const done = completeChallenge(completeChallenge(blank(), "one", "a"), "one", "b");
    expect(canReset(done, one)).toBe(true);
    expect(canReset(done, { kind: "overview" })).toBe(false);
    const reset = resetTo(done, one);
    expect(reset.stages[0].challengeStates.map(({ succeeded }) => succeeded)).toEqual([false, false]);
    expect(reset.stages[0].completion).toBe("ready");
  });
});

describe("answerShown", () => {
  /** A game whose second challenge takes another answer. */
  const answered = game(
    ["game-overview-stages"],
    [stage("one", [challenge("a"), { ...challenge("b"), solution: { answers: ["OTHER"] } }])],
  );

  it("answers the challenge on screen, solving it when the keyword is right", () => {
    const open = enterStage(createBlankGameState(answered), "one")!;
    expect(answerShown(open, "nope")).toBe(open);
    expect(answerShown(open, "OTHER")).toBe(open);
    const solved = answerShown(open, "ANSWER");
    expect(solved.stages[0].challengeStates.map(({ succeeded }) => succeeded)).toEqual([true, false]);
  });

  it("answers nothing with no stage open", () => {
    const state = createBlankGameState(answered);
    expect(answerShown(state, "A")).toBe(state);
  });
});

describe("completeShown", () => {
  const two = game(["game-overview-stages"], [stage("one", [challenge("a"), challenge("b")])]);

  it("finds and completes the unsolved challenges on screen, and nothing on the overview", () => {
    const overview = createBlankGameState(two);
    expect(unsolvedShown(overview)).toEqual([]);
    expect(completeShown(overview)).toBe(overview);

    const open = enterStage(overview, "one")!;
    const [first] = unsolvedShown(open);
    expect(first).toEqual({ stageId: "one", challengeId: "a" });
    const done = completeShown(open);
    expect(done.stages[0].challengeStates.find(({ challenge: c }) => c.id === "a")?.succeeded).toBe(true);
  });

  it("leaves out challenges already solved", () => {
    const open = enterStage(createBlankGameState(two), "one")!;
    const solved = completeChallenge(open, "one", "a");
    expect(unsolvedShown(solved).map(({ challengeId }) => challengeId)).not.toContain("a");
  });
});

describe("queueHudEffect", () => {
  it("queues a reward or sound from no scene, with no delay and no event", () => {
    const state = queueHudEffect(blank(), { reward: { animation: "stars" }, players: "all" });
    expect(state.session.effects).toEqual([
      {
        id: 1,
        effect: { reward: { animation: "stars" }, players: "all" },
        delayMs: 0,
        scope: "hud",
        event: { id: "", interaction: "", player: 0 },
        actionId: undefined,
      },
    ]);
  });
});

describe("soundResources", () => {
  it("lists the resources whose files are sounds, ignoring any query", () => {
    expect(
      soundResources({
        chime: { type: "local", target: "sounds/chime.mp3" },
        ding: { type: "url", target: "https://example.com/ding.OGG?v=2" },
        logo: { type: "local", target: "images/logo.png" },
        film: { type: "local", target: "videos/intro.mp4" },
      }),
    ).toEqual(["chime", "ding"]);
    expect(soundResources(undefined)).toEqual([]);
  });
});

describe("closeStep", () => {
  it("closes a challenge picked in a stage of several back to its stage", () => {
    const focused = goTo(blank(), { kind: "challenge", stageId: "one", challengeId: "b" })!;
    const step = closeStep(focused);
    expect(step.question).toBe("Close this challenge?");
    expect(step.next!.current.stageId).toBe("one");
    expect(step.next!.session.focusedChallenge).toBeNull();
  });

  it("closes a stage, or a challenge alone in its stage, back to the overview", () => {
    const open = enterStage(blank(), "one")!;
    expect(closeStep(open)).toMatchObject({ question: "Close this stage?", next: { current: { stageId: null } } });
    const lone = createBlankGameState(game(["game-overview-stages"], [stage("one", [challenge("a")])]));
    const focused = goTo(lone, { kind: "challenge", stageId: "one", challengeId: "a" })!;
    expect(closeStep(focused)).toMatchObject({ question: "Close this stage?", next: { current: { stageId: null } } });
  });

  it("leaves the overview for the game's landing page", () => {
    expect(closeStep(blank())).toEqual({ question: "Close this game?" });
  });
});
