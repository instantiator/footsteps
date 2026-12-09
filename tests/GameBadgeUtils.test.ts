import { describe, expect, it } from "vitest";
import { gameIndicators } from "../src/components/core/logic/GameBadgeUtils";
import { completeChallenge } from "../src/components/core/logic/GameStateUtils";
import type { GameData } from "../src/entities/data/GameData";
import { createBlankGameState } from "../src/entities/state/GameState";
import { simpleGameData } from "./data/SampleGameState";

/** The sample game (3 stages, 4 challenges, no settings) with some changes. */
const game = (changes: Partial<GameData> = {}): GameData => ({ ...simpleGameData, ...changes });

/** The sample game with a scene mode on its title scene. */
const withTitleScene = (scene: "2D" | "2.5D"): GameData =>
  game({ scenes: simpleGameData.scenes.map((s) => ({ ...s, scene })) });

/** A saved game with these challenges solved. */
const savedWith = (...solved: [string, string][]) =>
  solved.reduce(
    (state, [stage, challenge]) => completeChallenge(state, stage, challenge),
    createBlankGameState(simpleGameData),
  );

describe("gameIndicators", () => {
  it("describes a game with no settings as 2D, needing nothing, silent, with no progress", () => {
    expect(gameIndicators(game())).toEqual({
      modes: ["2D"],
      camera: false,
      music: false,
      sfx: false,
      qr: false,
      progress: undefined,
    });
  });

  it("lists every scene mode the game uses, in order", () => {
    expect(gameIndicators(game({ modules: { scene: "2.5D" } })).modes).toEqual(["2.5D"]);
    expect(gameIndicators({ ...withTitleScene("2.5D"), modules: { scene: "2D" } }).modes).toEqual(["2D", "2.5D"]);
  });

  it.each([
    [true, { avatar: { mode: "camera" as const } }],
    [false, { avatar: { mode: "camera" as const, fallback: "mouse-feet" as const } }],
    [false, { avatar: { mode: "mouse-feet" as const } }],
  ])("shows the camera (%s) only when the game can't be played without it", (camera, modules) => {
    expect(gameIndicators(game({ modules })).camera).toBe(camera);
  });

  it("says a scene requiring the camera makes the game need it, whatever the game's own setting", () => {
    const scenes = simpleGameData.scenes.map((s) => ({ ...s, avatar: { mode: "camera" as const } }));
    expect(gameIndicators(game({ scenes, modules: { avatar: { mode: "mouse" } } })).camera).toBe(true);
  });

  it("shows progress only for a saved game, as a whole percentage of its challenges", () => {
    expect(gameIndicators(game(), savedWith()).progress).toBe(0);
    expect(gameIndicators(game(), savedWith(["stage-1", "stage-1-challenge-1"])).progress).toBe(25);
    const all = savedWith(
      ["stage-1", "stage-1-challenge-1"],
      ["stage-2", "stage-2-challenge-1"],
      ["stage-2", "stage-2-challenge-2"],
      ["stage-3", "stage-3-challenge-1"],
    );
    expect(gameIndicators(game(), all).progress).toBe(100);
  });

  it.each([
    [{ music: true, sfx: false }, { openingMusicResource: "tune" }],
    [{ music: false, sfx: true }, { stageCompletedSoundResource: "ding" }],
    [
      { music: true, sfx: true },
      { closingMusicResource: "tune", stageOpenedSoundResource: "ding" },
    ],
  ])("shows %o from the game's sounds", (expected, sounds) => {
    expect(gameIndicators(game({ sounds }))).toMatchObject(expected);
  });

  it("counts a rule's sound action as a sound effect", () => {
    const scenes = simpleGameData.scenes.map((s) => ({
      ...s,
      component: { ...s.component, rules: [{ on: { start: true as const }, do: [{ sound: "pop" }] }] },
    }));
    expect(gameIndicators(game({ scenes })).sfx).toBe(true);
  });

  it("shows QR codes for a game with a scene that reads them", () => {
    const scenes = simpleGameData.scenes.map((s) => ({ ...s, qr: { enabled: true } }));
    expect(gameIndicators(game({ scenes })).qr).toBe(true);
  });
});
