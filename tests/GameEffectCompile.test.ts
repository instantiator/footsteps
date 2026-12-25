import { afterEach, describe, expect, it, vi } from "vitest";
import { localGames } from "./helpers/LocalGames";
import { compileGameRules } from "../src/components/core/logic/GameRuleCompile";
import type { GameData } from "../src/entities/data/GameData";
import type { GameRule, GameSceneMode } from "../src/entities/data/scenes/GameSceneData";
import type { GameSceneAvatarData } from "../src/entities/data/scenes/GameAvatarData";
import type { GameEffect } from "../src/entities/data/scenes/GameEffectData";
import { challenge, game, stage } from "./data/GameBuilders";

const ON_CAMERA: GameSceneAvatarData = { mode: "camera", fallback: "mouse" };
const CHALLENGE_SCENE = "stages[0] (lava) › challenges[0] (floor) › scenes[0] (challenge-in-progress)";
const RULE = `${CHALLENGE_SCENE} › rules[0]`;

/** A game whose only challenge scene has the given rules, with the camera on unless the test says otherwise. */
const gameWith = (rules: GameRule[], camera: GameSceneAvatarData | undefined = ON_CAMERA): GameData => {
  const data = game(["game-overview-stages"], [stage("lava", [challenge("floor")])]);
  const [scene] = data.stages[0].challenges[0].scenes;
  scene.component.rules = rules;
  scene.avatar = camera;
  return data;
};

/** Compiling a game whose challenge has one rule, firing on a click and doing this. */
const compilingEffect = (effect: GameEffect, camera?: GameSceneAvatarData) => () =>
  compileGameRules(gameWith([{ on: { interact: ["click"], target: "#a" }, do: [effect] }], camera));

/** Compiling a game whose challenge has one rule with this trigger. */
const compilingTrigger = (on: GameRule["on"]) => () => compileGameRules(gameWith([{ on, do: [] }]));

/** An effect the types wouldn't allow, as game data could give. */
const invalid = (json: string) => JSON.parse(json) as GameEffect;

afterEach(() => vi.unstubAllGlobals());

describe("effects when the game loads", () => {
  it("accepts every effect with sensible values", () => {
    const effects: GameEffect[] = [
      { effect: "quake", target: "#a", dx: 1, dy: 1, durationMs: "indefinite", cycleMs: 100, easing: "ease-out" },
      { effect: "item-fall", durationMs: "indefinite", cycleMs: 1000 },
      { effect: "item-move", start: { left: 1, top: 2 }, end: { by: { left: 0, top: -10 } } },
      { effect: "item-move", end: { from: "#platform", left: 0, top: -10 } },
      {
        effect: "highlight",
        durationMs: "indefinite",
        sequence: [{ filter: "brightness(2)", shadow: "0 0 2cqw gold" }],
      },
      { effect: "highlight", target: ".player-1", sequence: [{ filter: "drop-shadow(0 0 1cqw gold)" }] },
      { effect: "quake", target: ".player", dx: 1 },
      { effect: "player-fall", durationMs: 1000 },
      { effect: "player-spin-away", angle: { min: -60, max: 60 }, zoom: 0.3, opacity: 0, rotations: 2 },
      { effect: "player-invisible", durationMs: 500 },
      { effect: "player-visible", players: "all" },
      { effect: "player-static", durationMs: "indefinite", pixelSize: 0.5, proportion: 0.6, easeMs: 500 },
      { effect: "player-freeze" },
      { effect: "player-unfreeze", delayMs: 3000 },
      { effect: "player-restore", players: "all", durationMs: 500 },
      { effect: "stop", target: "#a", stop: "highlight" },
      { effect: "stop", players: "all", stop: "player-static" },
      { effect: "item-move", target: "#a", end: { left: 0, top: 0 }, durationMs: "3000 - state.score * 10" },
      { effect: "quake", target: "#a", durationMs: "indefinite", cycleMs: "random(50, 150)" },
      { effect: "quake", target: "#a", durationMs: 5000, rampInMs: 1000, rampOutMs: 1000 },
      { effect: "player-fall", durationMs: "state.ms", delayMs: "random(0, 500)" },
      { effect: "item-slide", target: "#a", to: { y: 115 }, durationMs: "max(1500, 4000 - state.n * 50)" },
      {
        effect: "item-slide",
        to: { x: "right-wall", y: { from: "horizon", by: "state.d" }, z: "scale.chest" },
        easing: "ease-in",
        durationMs: 1000,
      },
    ];
    for (const effect of effects) expect(compilingEffect(effect)).not.toThrow();
  });

  it.each([
    ["an unknown effect", invalid('{ "effect": "wobble" }'), 'there is no effect "wobble"'],
    ["a negative duration", { effect: "quake", durationMs: -1 }, "durationMs can't be negative"],
    ["a negative cycle", { effect: "item-fall", cycleMs: -1 }, "cycleMs can't be negative"],
    ["a target that doesn't parse", { effect: "quake", target: "##" }, '"##" is not a valid CSS selector'],
    ["a position's element that doesn't parse", { effect: "item-move", end: { from: "##", left: 0, top: 0 } }, '"##"'],
    ["indefinite falling", { effect: "player-fall", durationMs: "indefinite" }, "as it must finish"],
    ["indefinite spinning", { effect: "player-spin-away", durationMs: "indefinite" }, "as it must finish"],
    ["indefinite fading", { effect: "player-invisible", durationMs: "indefinite" }, "as it must finish"],
    ["indefinite showing", { effect: "player-visible", durationMs: "indefinite" }, "as it must finish"],
    ["indefinite restoring", { effect: "player-restore", durationMs: "indefinite" }, "as it must finish"],
    ["a move with no end", invalid('{ "effect": "item-move" }'), "item-move needs an end"],
    ["a slide with nowhere to go", invalid('{ "effect": "item-slide" }'), "item-slide needs a place to slide to"],
    ["a slide to a number", invalid('{ "effect": "item-slide", "to": 115 }'), "needs a place"],
    ["a slide on no axis", { effect: "item-slide", to: {} }, "at least one of x, y and z"],
    [
      "a slide limited by a screen edge on the wrong axis",
      { effect: "item-slide", to: { z: 0 }, atMost: { z: "at-left-edge" } },
      "atMost.z must be a number, or a place or screen edge on the z axis",
    ],
    [
      "a slide limited by something that isn't a place",
      invalid('{ "effect": "item-slide", "to": { "x": 0 }, "atLeast": { "x": "state.x" } }'),
      "atLeast.x must be",
    ],
    ["indefinite sliding", { effect: "item-slide", to: { y: 0 }, durationMs: "indefinite" }, "as it must finish"],
    [
      "a slide on a player",
      { effect: "item-slide", target: ".player", to: { y: 0 } },
      "item-slide would move a player's",
    ],
    ["a highlight with no sequence", invalid('{ "effect": "highlight" }'), "needs a sequence"],
    ["an empty sequence", { effect: "highlight", sequence: [] }, "needs a sequence"],
    ["a negative step", { effect: "highlight", sequence: [{ durationMs: -1 }] }, "sequence[0].durationMs"],
    ["min above max", { effect: "player-spin-away", angle: { min: 10, max: 0 } }, "angle.min can't be above"],
    ["no zoom", { effect: "player-spin-away", zoom: 0 }, "zoom must be above 0"],
    ["too much opacity", { effect: "player-spin-away", opacity: 2 }, "opacity must be between"],
    ["no pixels", { effect: "player-static", pixelSize: 0 }, "pixelSize must be above 0"],
    ["too much static", { effect: "player-static", proportion: -1 }, "proportion must be between"],
    ["negative easing time", { effect: "player-static", easeMs: -1 }, "easeMs can't be negative"],
    ["negative fade time", { effect: "player-static", easeOutMs: -1 }, "easeOutMs can't be negative"],
    ["too much item static", { effect: "item-static", proportion: 2 }, "proportion must be between"],
    ["a fall on a player", { effect: "item-fall", target: ".player-1" }, "use player-fall instead"],
    ["a spin away on a player", { effect: "item-spin-away", target: ".player" }, "use player-spin-away instead"],
    ["an item spin with no zoom", { effect: "item-spin-away", zoom: 0 }, "zoom must be above 0"],
    ["a move on a player", { effect: "item-move", target: ".player", end: { left: 0, top: 0 } }, "item-move would"],
    [
      "a shadow on a player",
      { effect: "highlight", target: ".player", sequence: [{ shadow: "0 0 1cqw gold" }] },
      "use filter: drop-shadow() instead",
    ],
    [
      "an outline on a player",
      { effect: "highlight", target: ".player-2", sequence: [{ outline: "1px solid red" }] },
      "use filter: drop-shadow() instead",
    ],
    ["a negative quake ramp", { effect: "quake", rampInMs: -1 }, "can't be negative"],
    [
      "a ramp on an endless quake",
      { effect: "quake", durationMs: "indefinite", rampOutMs: 500 },
      'need a durationMs, not "indefinite"',
    ],
    ["stopping a fall", { effect: "stop", stop: "player-fall" }, "player-fall can't be stopped"],
    ["stopping a spin", { effect: "stop", stop: "player-spin-away" }, "player-spin-away can't be stopped"],
    ["stopping a freeze", { effect: "stop", stop: "player-freeze" }, "player-freeze can't be stopped"],
    ["stopping a stop", { effect: "stop", stop: "stop" }, "stop can't be stopped"],
    ["stopping nothing", { effect: "stop", stop: "wobble" }, 'there is no effect "wobble" to stop'],
  ] satisfies [string, GameEffect, string][])("rejects %s, naming the rule", (_, effect, message) => {
    expect(compilingEffect(effect)).toThrow(`${RULE}.do[0]: `);
    expect(compilingEffect(effect)).toThrow(message);
  });

  it.each([
    ["a slide to a place on another axis", { effect: "item-slide", to: { x: "horizon" } }, '.to.x: "horizon" isn\'t'],
    ["a slide by a place", { effect: "item-slide", to: { y: { by: "front" } } }, ".to.y.by: an offset needs an amount"],
    ["a slide to an unparsed place", { effect: "item-slide", to: { z: "1 +" } }, ".to.z"],
  ] satisfies [string, GameEffect, string][])("rejects %s, naming where it is", (_, effect, message) => {
    expect(compilingEffect(effect)).toThrow(`${RULE}.do[0]${message}`);
  });

  it("rejects an easing the browser can't parse, and accepts one it can", () => {
    vi.stubGlobal("CSS", { supports: (_: string, value: string) => value === "ease-in" });
    expect(compilingEffect({ effect: "quake", easing: "ease-in" })).not.toThrow();
    expect(compilingEffect({ effect: "quake", easing: "wobbly" })).toThrow(`${RULE}.do[0]: easing: "wobbly"`);
    expect(compilingEffect({ effect: "highlight", sequence: [{ easing: "wobbly" }] })).toThrow("sequence[0].easing");
  });

  it("rejects a reward whose target doesn't parse", () => {
    const rule: GameRule = {
      on: { interact: ["click"], target: "#a" },
      do: [{ reward: { animation: "stars" }, target: "##" }],
    };
    expect(() => compileGameRules(gameWith([rule]))).toThrow(`${RULE}.do[0]: target: "##"`);
  });
});

describe("triggers when the game loads", () => {
  it("lets jump alone leave out its target", () => {
    expect(compilingTrigger({ interact: "jump" })).not.toThrow();
    expect(compilingTrigger({ interact: ["jump"] })).not.toThrow();
  });

  it.each([
    ["another interaction", { interact: ["hand-enter"] }],
    ["jump with another interaction", { interact: ["jump", "click"] }],
    ["jump-from", { interact: "jump-from" }],
  ] satisfies [string, GameRule["on"]][])("makes %s name a target", (_, on) => {
    expect(compilingTrigger(on)).toThrow(`${RULE}.on.target: only "jump"`);
  });

  it("makes near interactions name a distance, and only them", () => {
    expect(compilingTrigger({ interact: ["near-enter"], target: "#a", within: 10 })).not.toThrow();
    expect(compilingTrigger({ interact: ["near-exit"], target: "#a" })).toThrow(`${RULE}.on.within: near interactions`);
    expect(compilingTrigger({ interact: ["click"], target: "#a", within: 10 })).toThrow("only near interactions");
    expect(compilingTrigger({ interact: ["near-enter"], target: "#a", within: -1 })).toThrow("can't be negative");
  });

  it("allows holdMs on near-enter, and not near-exit", () => {
    expect(compilingTrigger({ interact: ["near-enter"], target: "#a", within: 1, holdMs: 100 })).not.toThrow();
    expect(compilingTrigger({ interact: ["near-exit"], target: "#a", within: 1, holdMs: 100 })).toThrow(
      "only entering interactions can be held",
    );
  });

  it("checks an effect end names an effect, and its target", () => {
    expect(compilingTrigger({ effectEnd: "player-fall" })).not.toThrow();
    expect(compilingTrigger({ effectEnd: "item-fall", target: "#bridge" })).not.toThrow();
    expect(compilingTrigger({ effectEnd: "wobble" })).toThrow(`${RULE}.on.effectEnd: there is no effect "wobble"`);
    expect(compilingTrigger({ effectEnd: "stop" })).toThrow('there is no effect "stop"');
    expect(compilingTrigger({ effectEnd: "item-fall", target: "##" })).toThrow(`${RULE}.on.target`);
  });
});

describe("the camera when the game loads", () => {
  const fall: GameEffect = { effect: "player-fall" };

  it("names the rule and scene of a player effect where the camera is off", () => {
    expect(compilingEffect(fall, { mode: "mouse" })).toThrow(
      `${RULE}.do[0]: player-fall needs a player, but this scene's avatar mode is never "camera"`,
    );
  });

  it.each([
    ["mouse", { mode: "mouse" }, true],
    ["set nowhere", {}, true],
    ["camera with a fallback", { mode: "camera", fallback: "mouse" }, false],
    ["camera", { mode: "camera" }, false],
  ] satisfies [string, GameSceneAvatarData, boolean][])("with the scene's avatar %s", (_, camera, rejected) => {
    const compiling = compilingEffect(fall, camera);
    if (rejected) expect(compiling).toThrow("needs a player");
    else expect(compiling).not.toThrow();
  });

  it.each([
    ["each player-* effect", { effect: "player-restore" }],
    ["a players property", { effect: "stop", players: "all" }],
    ["a player target", { effect: "quake", target: ".player-1" }],
  ] satisfies [string, GameEffect][])("covers %s", (_, effect) => {
    expect(compilingEffect(effect, { mode: "mouse" })).toThrow("needs a player");
  });

  it("covers a reward from a player, but not other rewards or effects", () => {
    const withReward = (extra: object) =>
      gameWith([{ on: { interact: ["click"], target: "#a" }, do: [{ reward: { animation: "stars" }, ...extra }] }], {
        mode: "mouse",
      });
    expect(() => compileGameRules(withReward({ players: "triggering" }))).toThrow("reward needs a player");
    expect(() => compileGameRules(withReward({ target: ".player" }))).toThrow("reward needs a player");
    expect(() => compileGameRules(withReward({ target: "#b" }))).not.toThrow();
    expect(compilingEffect({ effect: "quake", target: "#b" }, { mode: "mouse" })).not.toThrow();
  });

  it("rejects a rule only the camera could fire, and not one with a pointer interaction too", () => {
    const rule = (interact: GameRule["on"]) => gameWith([{ on: interact, do: [] }], { mode: "mouse" });
    expect(() => compileGameRules(rule({ interact: ["near-enter"], target: "#a", within: 1 }))).toThrow(
      `${RULE}.on: nothing can fire this rule`,
    );
    expect(() => compileGameRules(rule({ interact: "jump" }))).toThrow("nothing can fire this rule");
    expect(() => compileGameRules(rule({ interact: ["hand-enter", "click"], target: "#a" }))).not.toThrow();
    expect(() => compileGameRules(rule({ start: true }))).not.toThrow();
  });

  it("lets mouse-feet fire foot, any and jump rules, but not hand rules, and the mouse none of them", () => {
    const rule = (interact: GameRule["on"], avatar: GameSceneAvatarData) => () =>
      compileGameRules(gameWith([{ on: interact, do: [] }], avatar));
    const feet: GameSceneAvatarData = { mode: "mouse-feet" };
    expect(rule({ interact: ["foot-enter"], target: "#a" }, feet)).not.toThrow();
    expect(rule({ interact: ["any-exit"], target: "#a" }, feet)).not.toThrow();
    expect(rule({ interact: "jump" }, feet)).not.toThrow();
    expect(rule({ interact: ["hand-enter"], target: "#a" }, feet)).toThrow(
      `${RULE}.on: nothing can fire this rule, as no avatar mode this scene can have (mouse-feet) fires its interactions`,
    );
    expect(rule({ interact: ["foot-enter"], target: "#a" }, { mode: "mouse" })).toThrow("nothing can fire this rule");
    expect(rule({ interact: ["foot-enter"], target: "#a" }, { mode: "camera", fallback: "mouse-feet" })).not.toThrow();
  });

  it("keeps player effects to scenes that can have the camera", () => {
    expect(compilingEffect(fall, { mode: "mouse-feet" })).toThrow("needs a player");
  });

  describe("by inheritance", () => {
    const compiled = (change: (data: GameData) => void) => () => {
      const data = gameWith([{ on: { start: true }, do: [fall] }]);
      delete data.stages[0].challenges[0].scenes[0].avatar;
      change(data);
      return compileGameRules(data);
    };

    it("defaults to off", () => {
      expect(compiled(() => {})).toThrow("needs a player");
    });

    it("follows the game's module", () => {
      expect(
        compiled((data) => {
          data.modules = { avatar: ON_CAMERA };
        }),
      ).not.toThrow();
    });

    it("follows an overview a stage shows behind it", () => {
      expect(
        compiled((data) => {
          data.scenes[0].avatar = ON_CAMERA;
          data.stages[0].showOverview = true;
        }),
      ).not.toThrow();
    });

    it("ignores an overview the stage doesn't show", () => {
      expect(
        compiled((data) => {
          data.scenes[0].avatar = ON_CAMERA;
        }),
      ).toThrow("needs a player");
    });

    it("follows the stage's shared scene over the overview", () => {
      expect(
        compiled((data) => {
          data.scenes[0].avatar = ON_CAMERA;
          data.stages[0].scenes = [
            { purpose: "shared", avatar: { mode: "mouse" }, component: data.scenes[0].component },
          ];
        }),
      ).toThrow("needs a player");
    });

    it("lets a scene's own setting win", () => {
      expect(
        compiled((data) => {
          data.modules = { avatar: ON_CAMERA };
          data.stages[0].challenges[0].scenes[0].avatar = { mode: "mouse" };
        }),
      ).toThrow("needs a player");
    });

    it("uses a reset scene's setting over its parent's, and its parent's when it has none", () => {
      const withReset = (reset: GameSceneAvatarData | undefined, parent: GameSceneAvatarData) => () => {
        const data = gameWith([], parent);
        const [scene] = data.stages[0].challenges[0].scenes;
        scene.resetScene = {
          avatar: reset,
          component: { ...scene.component, rules: [{ on: { start: true }, do: [fall] }] },
        };
        return compileGameRules(data);
      };
      expect(withReset({ mode: "camera", fallback: "mouse" }, { mode: "mouse" })).not.toThrow();
      expect(withReset({ mode: "mouse" }, ON_CAMERA)).toThrow(`${CHALLENGE_SCENE} › resetScene › rules[0].do[0]`);
      expect(withReset(undefined, ON_CAMERA)).not.toThrow();
    });

    it("counts a challenge shown alongside that turns the camera on, as that turns it on for all", () => {
      const sideBySide = (challengeChunking: number) => () => {
        const data = gameWith([{ on: { start: true }, do: [fall] }], { mode: "mouse" });
        data.stages[0].challengeChunking = challengeChunking;
        data.stages[0].challenges.push({
          ...challenge("other"),
          scenes: [{ ...challenge("other").scenes[0], avatar: ON_CAMERA }],
        });
        return compileGameRules(data);
      };
      expect(sideBySide(2)).not.toThrow();
      expect(sideBySide(1)).toThrow("needs a player");
    });

    it("doesn't count a challenge that turns the camera on in another chunk", () => {
      const data = gameWith([{ on: { start: true }, do: [fall] }], { mode: "mouse" });
      data.stages[0].challengeChunking = 2;
      const other = (id: string, avatar?: GameSceneAvatarData) => ({
        ...challenge(id),
        scenes: [{ ...challenge(id).scenes[0], avatar }],
      });
      data.stages[0].challenges.push(other("beside"), other("next-chunk", ON_CAMERA));
      expect(() => compileGameRules(data)).toThrow("needs a player");
    });

    it("rejects two challenges that can turn the camera on in one chunk, and allows them in different chunks", () => {
      const twoCameras = (challengeChunking: number) => () => {
        const data = gameWith([], ON_CAMERA);
        data.stages[0].challengeChunking = challengeChunking;
        data.stages[0].challenges.push({
          ...challenge("other"),
          scenes: [{ ...challenge("other").scenes[0], avatar: ON_CAMERA }],
        });
        return compileGameRules(data);
      };
      expect(twoCameras(2)).toThrow('challenges "floor" and "other" are shown together');
      expect(twoCameras(1)).not.toThrow();
    });

    it('lets a video action target "event" only from a trigger with an element', () => {
      const playEvent = (on: GameRule["on"]) => () => compileGameRules(gameWith([{ on, do: [{ play: "event" }] }]));
      expect(playEvent({ interact: ["click"], target: "video" })).not.toThrow();
      expect(playEvent({ start: true })).toThrow("rules[0]");
    });

    it("warns of a typed answer in a dialog the camera can be on for, and not in one played by mouse", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const withAnswer = (avatar: GameSceneAvatarData) => {
        const data = gameWith([], avatar);
        const [scene] = data.stages[0].challenges[0].scenes;
        scene.component = { type: "scroll", data: {}, contents: [{ text: "Riddle", showInput: true }] };
        compileGameRules(data);
      };
      withAnswer({ mode: "mouse" });
      expect(warn).not.toHaveBeenCalled();
      withAnswer(ON_CAMERA);
      expect(warn).toHaveBeenCalledWith(
        expect.stringMatching(/contents\[0\]: a typed answer can't be given by camera/),
      );
      warn.mockRestore();
    });

    it("warns an author once for a game compiled twice, as React does in development", () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const data = gameWith([], ON_CAMERA);
      data.stages[0].challenges[0].scenes[0].component = {
        type: "scroll",
        data: {},
        contents: [{ text: "Riddle", showInput: true }],
      };

      compileGameRules(data);
      compileGameRules(data);

      expect(warn).toHaveBeenCalledTimes(1);
      warn.mockRestore();
    });

    it("allows challenges side by side only when each is 2D, and a challenge alone in any mode", () => {
      const pair = (
        mine: GameSceneMode | undefined,
        theirs: GameSceneMode | undefined,
        gameScene: GameSceneMode | undefined,
        challengeChunking = 2,
      ) => {
        const data = gameWith([], { mode: "mouse" });
        data.modules = { ...data.modules, scene: gameScene };
        data.stages[0].challengeChunking = challengeChunking;
        data.stages[0].challenges[0].scenes[0].scene = mine;
        data.stages[0].challenges.push({
          ...challenge("other"),
          scenes: [{ ...challenge("other").scenes[0], scene: theirs }],
        });
        return () => compileGameRules(data);
      };
      expect(pair("2D", "2D", "2.5D")).not.toThrow();
      expect(pair(undefined, undefined, undefined)).not.toThrow(); // 2D by default
      expect(pair("2D", undefined, "2.5D")).toThrow('challenge "other" is shown beside others');
      expect(pair("2.5D", "2D", undefined)).toThrow('challenge "floor" is shown beside others');
      expect(pair("2.5D", undefined, "2.5D", 1)).not.toThrow();
    });

    it("counts a challenge turning the camera on for its stage's shared scene", () => {
      expect(
        compiled((data) => {
          const shared = { ...data.scenes[0].component, rules: [{ on: { start: true as const }, do: [fall] }] };
          data.stages[0].scenes = [{ purpose: "shared", component: shared }];
          const [scene] = data.stages[0].challenges[0].scenes;
          scene.component = { ...scene.component, rules: [] };
          scene.avatar = ON_CAMERA;
        }),
      ).not.toThrow();
    });
  });

  it("doesn't fault any game in the local repository", () => {
    for (const data of Object.values(localGames())) {
      expect(() => compileGameRules(data)).not.toThrow();
    }
  });

  it("rejects an old layer class as a target, naming the new one", () => {
    expect(compilingEffect({ effect: "quake", target: ".display-background" })).toThrow(
      `${RULE}.do[0]: target: ".display-background" is now ".scene-background"`,
    );
  });

  it.each([
    ".scene-foreground",
    ".display-foreground",
    "#overview-foreground-container",
    "#stage-background-container",
  ])("rejects a layer that is gone, %s, naming the layers there are", (target) => {
    expect(compilingEffect({ effect: "quake", target })).toThrow(
      `${RULE}.do[0]: target: "${target}" is gone: the layers are now .scene-background, .scene-interaction and .scene-overlay`,
    );
  });
});
