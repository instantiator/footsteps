import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { gameQrCodes, gameUsesQr } from "../src/components/core/logic/GameQrCodes";
import type { GameData } from "../src/entities/data/GameData";
import type { GameRepository } from "../src/entities/GameRepository";
import type { GameRule } from "../src/entities/data/scenes/GameSceneData";
import type { GameQrData } from "../src/entities/data/scenes/GameQrData";
import { challenge, game, stage } from "./data/GameBuilders";

/** A game of one challenge (answered "ANSWER") whose scene has these QR settings and rules. */
const withScene = (qr?: GameQrData, rules: GameRule[] = []): GameData => {
  const data = game(["game-overview-title"], [stage("s", [challenge("c")])]);
  const [scene] = data.stages[0].challenges[0].scenes;
  scene.qr = qr;
  scene.component.rules = rules;
  return data;
};

describe("gameQrCodes", () => {
  it("lists a scene's codes, plain trigger codes, and auto-submitted answers, trimmed, each once, in order", () => {
    const data = withScene({ codes: [" lamp ", "door"], autoSubmit: true }, [
      { on: { qr: "appear", code: "door" }, do: [] },
      { on: { qr: "near", code: "key", target: "#a", within: 5 }, do: [] },
      { on: { qr: "appear", code: "/^x/i" }, do: [] },
    ]);
    expect(gameQrCodes(data)).toEqual(["lamp", "door", "key", "ANSWER"]);
  });

  it("leaves out the answers of challenges that don't submit codes, and empty codes", () => {
    expect(gameQrCodes(withScene({ enabled: true, codes: ["", " "] }))).toEqual([]);
  });

  it("finds the rules demo's codes", () => {
    const repository = JSON.parse(readFileSync("public/game-repository.json", "utf8")) as GameRepository;
    expect(gameQrCodes(repository.games["rules-demo"])).toEqual(["hello", "lamp", "door", "sesame"]);
  });
});

describe("gameUsesQr", () => {
  it.each<[string, GameData]>([
    ["a scene that scans", withScene({ enabled: true })],
    ["a rule that turns scanning on", withScene(undefined, [{ on: { after: 10 }, do: [{ qrScanning: true }] }])],
    ["a scene that expects codes", withScene({ codes: ["a"] })],
  ])("is true for %s", (_, data) => {
    expect(gameUsesQr(data)).toBe(true);
  });

  it("is false for a game without codes, or that only turns scanning off", () => {
    expect(gameUsesQr(withScene())).toBe(false);
    expect(gameUsesQr(withScene(undefined, [{ on: { after: 10 }, do: [{ qrScanning: false }] }]))).toBe(false);
  });
});
