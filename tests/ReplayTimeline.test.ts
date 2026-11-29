import { describe, expect, it } from "vitest";
import type { RecordedFrameEntry, RecordedPlayer, RecordedRule } from "../src/debug/RecordingFormat";
import { describeRule, playerBars, rulesAt } from "../src/debug/ReplayTimeline";
import { noKeyPoints } from "../src/vision/VisionTypes";

/** A recorded player. */
const player = (id: number, role: RecordedPlayer["role"] = "player", number?: number): RecordedPlayer => ({
  id,
  number,
  role,
  offBy: 0,
  keyPoints: noKeyPoints(),
});

/** A frame at a time, with the given players and states. */
const frame = (
  index: number,
  videoMs: number,
  players: RecordedPlayer[],
  states: RecordedFrameEntry["states"] = {},
): RecordedFrameEntry => ({
  index,
  timestamp: videoMs,
  videoMs,
  inferenceMs: 20,
  width: 2,
  height: 2,
  detected: [],
  players,
  states,
});

describe("playerBars", () => {
  it("joins frames in the same place, each standing until the next, the last until the end", () => {
    const frames = [frame(0, 0, [player(1)]), frame(1, 100, [player(1)]), frame(2, 200, [player(1)])];
    expect(playerBars(frames, 500)).toEqual([{ id: 1, segments: [{ fromMs: 0, toMs: 500, where: "playing" }] }]);
  });

  it("splits a bar where the player's place changes, their game state winning over their role", () => {
    const frames = [
      frame(0, 0, [player(1, "player", 1)]),
      frame(1, 100, [player(1, "spectator", 1)]),
      frame(2, 200, [player(1, "held", 1)]),
      frame(3, 300, [player(1, "player", 1)], { 1: "frozen" }),
      frame(4, 400, [player(1, "player", 1)], { 1: "leaving" }),
    ];
    expect(playerBars(frames, 500)[0].segments.map(({ where }) => where)).toEqual([
      "playing",
      "spectator",
      "held",
      "frozen",
      "leaving",
    ]);
  });

  it("leaves a gap where a player wasn't seen", () => {
    const frames = [frame(0, 0, [player(1)]), frame(1, 100, []), frame(2, 200, [player(1)])];
    expect(playerBars(frames, 300)[0].segments).toEqual([
      { fromMs: 0, toMs: 100, where: "playing" },
      { fromMs: 200, toMs: 300, where: "playing" },
    ]);
  });

  it("gives a bar only to those seen, in the order first seen, with the last number they had", () => {
    const frames = [frame(0, 0, [player(2)]), frame(1, 100, [player(2, "player", 1), player(5, "spectator")])];
    expect(playerBars(frames, 200).map(({ id, number }) => ({ id, number }))).toEqual([
      { id: 2, number: 1 },
      { id: 5, number: undefined },
    ]);
    expect(playerBars([], 200)).toEqual([]);
  });
});

describe("rules on the replay", () => {
  const rule = (atMs: number): RecordedRule => ({ atMs, scope: "s", ruleIndex: atMs, on: { start: true } });
  const frames = [frame(0, 0, []), frame(1, 100, []), frame(2, 200, [])];

  it("finds the rules fired since the frame before", () => {
    const rules = [rule(0), rule(50), rule(100), rule(150)];
    expect(rulesAt(rules, frames, frames[1]).map(({ atMs }) => atMs)).toEqual([50, 100]);
    expect(rulesAt(rules, frames, frames[0]).map(({ atMs }) => atMs)).toEqual([0]);
  });

  it("says where a rule is, its trigger, and who fired it", () => {
    const door: RecordedRule = {
      atMs: 0,
      scope: "challenge:pits",
      ruleIndex: 3,
      on: { interact: ["foot-enter"], target: ".door-area" },
      element: "door-mat",
      interaction: "foot-enter",
      player: 1,
    };
    expect(describeRule(door)).toBe("challenge:pits › rules[3], interact/target, foot-enter on #door-mat, by player 1");
    expect(describeRule(rule(0))).toBe("s › rules[0], start");
  });
});
