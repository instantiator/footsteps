import { describe, expect, it } from "vitest";
import {
  canModeFire,
  cameraModeOf,
  FEET_DEFAULTS,
  resolveAvatarMode,
  resolveSceneMode,
  resolveSpectators,
  challengesResetOnReturn,
} from "../src/components/core/logic/AvatarModeUtils";
import { getLayeredRenderData, type LayeredGameSceneRenderData } from "../src/components/core/logic/RenderDataUtils";
import type { GameSceneMode } from "../src/entities/data/scenes/GameSceneData";
import type { GameSceneAvatarData } from "../src/entities/data/scenes/GameAvatarData";
import type { GameData } from "../src/entities/data/GameData";
import { createBlankGameState } from "../src/entities/state/GameState";
import { scroll } from "./data/GameBuilders";

/** Avatar settings to give each level of a test game. */
interface AvatarSettings {
  /** The game's `modules.avatar`, or none. */
  game?: GameSceneAvatarData;
  /** The overview scene's settings, or none. */
  overview?: GameSceneAvatarData;
  /** The stage scene's settings, or none. */
  stage?: GameSceneAvatarData;
  /** One per challenge; `undefined` leaves that challenge with no settings. */
  challenges?: (GameSceneAvatarData | undefined)[];
}

/** A one-stage game whose scenes carry the given avatar settings. */
const gameWithAvatar = ({ game, overview, stage, challenges = [undefined] }: AvatarSettings = {}): GameData => ({
  title: "Avatar Game",
  description: "A game for avatar tests.",
  gameContainerStyle: {},
  ...(game && { modules: { avatar: game } }),
  scenes: [{ purpose: "game-overview-stages", component: scroll(), avatar: overview }],
  stages: [
    {
      id: "stage-1",
      showOverview: true,
      scenes: [{ purpose: "shared", component: scroll(), avatar: stage }],
      challengeChunking: challenges.length,
      challenges: challenges.map((avatar, index) => ({
        id: `challenge-${index}`,
        solution: { answers: ["answer"] },
        scenes: [{ purpose: "challenge-in-progress", component: scroll(), avatar }],
      })),
    },
  ],
});

/** Resolves the avatar on the stages overview. */
const onOverview = (settings: AvatarSettings = {}) => {
  const gameData = gameWithAvatar(settings);
  const state = createBlankGameState(gameData);
  return resolveAvatarMode(gameData, getLayeredRenderData(state, {}, "game"));
};

/** Resolves the avatar while stage-1 and its challenges are showing. */
const inStage = (settings: AvatarSettings = {}) => {
  const gameData = gameWithAvatar(settings);
  const state = createBlankGameState(gameData);
  const inStageState = { ...state, current: { stageId: "stage-1", overviewScene: null } };
  const renderData: LayeredGameSceneRenderData = getLayeredRenderData(inStageState, {}, "game");
  return resolveAvatarMode(gameData, renderData);
};

const CAMERA_OR_MOUSE: GameSceneAvatarData = { mode: "camera", fallback: "mouse" };

describe("resolveAvatarMode", () => {
  it("defaults to the mouse, with no preview, when neither the game nor any scene sets it", () => {
    expect(onOverview()).toEqual({ mode: "mouse", fallback: undefined, preview: false, feet: FEET_DEFAULTS });
  });

  it("takes the game's settings when no scene sets them", () => {
    expect(inStage({ game: CAMERA_OR_MOUSE })).toEqual({
      mode: "camera",
      fallback: "mouse",
      preview: true,
      feet: FEET_DEFAULTS,
    });
    expect(inStage({ game: { ...CAMERA_OR_MOUSE, preview: false } })).toMatchObject({ preview: false });
  });

  it("inherits from the overview, then the stage, then a challenge, most specific first", () => {
    expect(inStage({ game: { mode: "mouse" }, overview: CAMERA_OR_MOUSE })).toMatchObject({ mode: "camera" });
    expect(inStage({ overview: CAMERA_OR_MOUSE, stage: { mode: "mouse-feet" } })).toMatchObject({
      mode: "mouse-feet",
    });
    expect(inStage({ stage: CAMERA_OR_MOUSE, challenges: [{ mode: "mouse" }] })).toMatchObject({ mode: "mouse" });
  });

  it("doesn't inherit from an overview the stage doesn't show", () => {
    const gameData = gameWithAvatar({ game: { mode: "mouse" }, overview: CAMERA_OR_MOUSE });
    gameData.stages[0].showOverview = false;
    const state = { ...createBlankGameState(gameData), current: { stageId: "stage-1", overviewScene: null } };
    expect(resolveAvatarMode(gameData, getLayeredRenderData(state, {}, "game"))).toMatchObject({ mode: "mouse" });
  });

  it("takes the fallback with its mode, not from a broader setting", () => {
    expect(inStage({ game: CAMERA_OR_MOUSE, stage: { mode: "camera" } })).toMatchObject({ fallback: undefined });
    expect(inStage({ game: CAMERA_OR_MOUSE, stage: { preview: false } })).toMatchObject({
      mode: "camera",
      fallback: "mouse",
      preview: false,
    });
  });

  it("lets the strongest active challenge win: camera, then mouse-feet, then mouse", () => {
    const both = (a: GameSceneAvatarData, b: GameSceneAvatarData) => inStage({ challenges: [a, b] }).mode;
    expect(both({ mode: "mouse" }, { mode: "mouse-feet" })).toBe("mouse-feet");
    expect(both({ mode: "mouse-feet" }, CAMERA_OR_MOUSE)).toBe("camera");
    expect(both(CAMERA_OR_MOUSE, { mode: "mouse" })).toBe("camera");
  });

  it("follows the chunk that shows: the camera for a chunk with a camera challenge, then the next chunk's mode", () => {
    const gameData = gameWithAvatar({ challenges: [CAMERA_OR_MOUSE, { mode: "mouse" }] });
    gameData.stages[0].challengeChunking = 1;
    const state = { ...createBlankGameState(gameData), current: { stageId: "stage-1", overviewScene: null } };
    const modeWith = (firstSolved: boolean) => {
      const [stage] = state.stages;
      const challengeStates = stage.challengeStates.map((c, i) => ({ ...c, succeeded: i === 0 && firstSolved }));
      const solved = { ...state, stages: [{ ...stage, challengeStates }] };
      return resolveAvatarMode(gameData, getLayeredRenderData(solved, {}, "game")).mode;
    };
    expect(modeWith(false)).toBe("camera");
    expect(modeWith(true)).toBe("mouse");
  });

  it("lets a challenge turn the preview on over a stage that turns it off, and off when none turns it on", () => {
    expect(
      inStage({ game: CAMERA_OR_MOUSE, stage: { preview: false }, challenges: [{ preview: true }] }),
    ).toMatchObject({
      preview: true,
    });
    expect(
      inStage({ game: CAMERA_OR_MOUSE, stage: { preview: true }, challenges: [{ preview: false }] }),
    ).toMatchObject({
      preview: false,
    });
  });

  it("takes the feet from the first challenge with them, over the stage's, the overview's and the game's, key by key", () => {
    const feet = inStage({
      game: { feet: { size: 4, color: "red", cursor: "hidden" } },
      overview: { feet: { size: 5 } },
      stage: { mode: "mouse-feet", feet: { color: "green" } },
      challenges: [undefined, { feet: { imageResource: "boots" } }, { feet: { size: 9 } }],
    }).feet;
    expect(feet).toEqual({ size: 5, color: "green", cursor: "hidden", imageResource: "boots" });
  });

  it("forces the preview off unless the mode is camera", () => {
    expect(onOverview({ game: { mode: "mouse-feet", preview: true }, overview: { preview: true } })).toMatchObject({
      preview: false,
    });
  });
});

describe("cameraModeOf", () => {
  it("turns camera mode on only for the camera", () => {
    expect(cameraModeOf({ mode: "camera", preview: true })).toEqual({ enabled: true, preview: true });
    expect(cameraModeOf({ mode: "mouse-feet", preview: true })).toEqual({ enabled: false, preview: false });
  });
});

describe("canModeFire", () => {
  it.each([
    ["mouse", "click", true],
    ["mouse", "foot-enter", false],
    ["mouse-feet", "mouse-enter", true],
    ["mouse-feet", "foot-exit", true],
    ["mouse-feet", "any-enter", true],
    ["mouse-feet", "jump-onto", true],
    ["mouse-feet", "hand-enter", false],
    ["mouse-feet", "near-enter", false],
    ["camera", "hand-enter", true],
  ] as const)("%s fires %s: %s", (mode, interaction, fires) => {
    expect(canModeFire(mode, interaction)).toBe(fires);
  });
});

/** Scene modes to give each level of a test game, as {@link AvatarSettings} does for avatars. */
interface SceneModes {
  game?: GameSceneMode;
  overview?: GameSceneMode;
  stage?: GameSceneMode;
  challenges?: (GameSceneMode | undefined)[];
}

/** A one-stage game whose scenes carry the given scene modes. */
const gameWithScenes = ({ game, overview, stage, challenges = [undefined] }: SceneModes): GameData => {
  const base = gameWithAvatar({ challenges: challenges.map(() => undefined) });
  return {
    ...base,
    ...(game && { modules: { scene: game } }),
    scenes: base.scenes.map((scene) => ({ ...scene, scene: overview })),
    stages: base.stages.map((s) => ({
      ...s,
      scenes: s.scenes?.map((scene) => ({ ...scene, scene: stage })),
      challenges: s.challenges.map((challenge, index) => ({
        ...challenge,
        scenes: challenge.scenes.map((scene) => ({ ...scene, scene: challenges[index] })),
      })),
    })),
  };
};

/** Resolves the scene mode on the stages overview, or while stage-1 and its challenges are showing. */
const sceneModeOf = (modes: SceneModes, inStageShown: boolean) => {
  const gameData = gameWithScenes(modes);
  const state = createBlankGameState(gameData);
  const shown = inStageShown ? { ...state, current: { stageId: "stage-1", overviewScene: null } } : state;
  return resolveSceneMode(gameData, getLayeredRenderData(shown, {}, "game"));
};

describe("resolveSceneMode", () => {
  it("defaults to 2D", () => {
    expect(sceneModeOf({}, false)).toBe("2D");
    expect(sceneModeOf({}, true)).toBe("2D");
  });

  it("inherits from the game, then the overview, then the stage, then a challenge, most specific first", () => {
    expect(sceneModeOf({ game: "2.5D" }, false)).toBe("2.5D");
    expect(sceneModeOf({ game: "2.5D", overview: "2D" }, false)).toBe("2D");
    expect(sceneModeOf({ overview: "2D", stage: "2.5D" }, true)).toBe("2.5D");
    expect(sceneModeOf({ stage: "2.5D", challenges: ["2D"] }, true)).toBe("2D");
  });

  it("lets a 2.5D challenge win over a 2D one", () => {
    expect(sceneModeOf({ challenges: ["2D", "2.5D"] }, true)).toBe("2.5D");
    expect(sceneModeOf({ stage: "2.5D", challenges: ["2D", undefined] }, true)).toBe("2D");
  });
});

describe("resolveSpectators", () => {
  it("takes a challenge's settings over the stage's and the game's, key by key, and none by default", () => {
    const gameData = gameWithAvatar({ challenges: [undefined, undefined] });
    gameData.modules = { spectators: { show: "shown", look: { opacity: 0.2 } } };
    gameData.stages[0].scenes![0].spectators = { fade: { to: 30 } };
    gameData.stages[0].challenges[1].scenes[0].spectators = { show: "hidden" };
    const state = createBlankGameState(gameData);
    const shown = getLayeredRenderData({ ...state, current: { stageId: "stage-1", overviewScene: null } }, {}, "game");
    expect(resolveSpectators(gameData, shown)).toEqual({ show: "hidden", look: { opacity: 0.2 }, fade: { to: 30 } });
    const plain = gameWithAvatar();
    expect(resolveSpectators(plain, getLayeredRenderData(createBlankGameState(plain), {}, "game"))).toEqual({});
  });
});

describe("challengesResetOnReturn", () => {
  it("picks the shown challenges whose settings, over the game's, reset on a return", () => {
    const gameData = gameWithAvatar({ challenges: [undefined, undefined, undefined] });
    gameData.modules = { spectators: { resetOnReturn: true } };
    gameData.stages[0].challenges[1].scenes[0].spectators = { resetOnReturn: false };
    const state = createBlankGameState(gameData);
    const shown = getLayeredRenderData({ ...state, current: { stageId: "stage-1", overviewScene: null } }, {}, "game");
    const ids = challengesResetOnReturn(gameData, shown)?.map(({ challengeId }) => challengeId);
    expect(ids).toEqual(["challenge-0", "challenge-2"]);
  });
});
