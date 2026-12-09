import { describe, expect, it } from "vitest";
import type { SceneQr } from "../src/components/core/layout/QrScanning";
import { QrMonitor, type QrWatch } from "../src/components/core/logic/QrMonitor";
import { compileGameRules } from "../src/components/core/logic/GameRuleCompile";
import type { GameQrTrigger } from "../src/entities/data/scenes/GameQrData";
import type { GameRule } from "../src/entities/data/scenes/GameSceneData";
import { challenge, game, stage } from "./data/GameBuilders";

/** A 10% square code with its top left at (x, y), in scene %. */
const code = (id: number, text: string, x = 0, y = 0): SceneQr => ({
  id,
  text,
  corners: [
    { x, y },
    { x: x + 10, y },
    { x: x + 10, y: y + 10 },
    { x, y: y + 10 },
  ],
});

/** A 20% square element at 50–70% both ways. */
const LAMP = { key: "lamp", id: "lamp", rect: { left: 50, top: 50, right: 70, bottom: 70 } };

const watch = (trigger: GameQrTrigger): QrWatch => ({ rule: "r", trigger, elements: [LAMP] });
const MEASURES = { aspect: 1, stillWithin: 1 };

/** A monitor for one watch, giving the texts of the codes that fire it at each update. */
const monitoring = (trigger: GameQrTrigger) => {
  const monitor = new QrMonitor();
  return (codes: SceneQr[], now: number) =>
    monitor.update(codes, [watch(trigger)], now, MEASURES).map(({ code: { text } }) => text);
};

describe("QrMonitor", () => {
  it("fires appear once per code as it appears, for matching text or pattern only", () => {
    const update = monitoring({ qr: "appear", code: "/^do/i" });
    expect(update([code(1, "Door"), code(2, "window")], 0)).toEqual(["Door"]);
    expect(update([code(1, "Door")], 10)).toEqual([]);
    expect(update([code(1, "Door"), code(3, "door")], 20)).toEqual(["door"]);
  });

  it("fires appear only once the code has been seen forMs", () => {
    const update = monitoring({ qr: "appear", forMs: 100 });
    expect(update([code(1, "a")], 0)).toEqual([]);
    expect(update([code(1, "a")], 100)).toEqual(["a"]);
  });

  it("fires disappear once the code has been gone forMs, and not if it comes back first", () => {
    const update = monitoring({ qr: "disappear", code: "a", forMs: 100 });
    update([code(1, "a"), code(2, "b")], 0);
    expect(update([], 10)).toEqual([]);
    expect(update([], 110)).toEqual(["a"]);
    expect(update([], 500)).toEqual([]);
    update([code(3, "a")], 600);
    update([], 610);
    expect(update([code(4, "a")], 700)).toEqual([]);
    expect(update([code(4, "a")], 900)).toEqual([]);
  });

  it("fires obscure when a code covers any of the element, once, and again after it moves off", () => {
    const update = monitoring({ qr: "obscure", target: "#lamp" });
    expect(update([code(1, "a", 0, 0)], 0)).toEqual([]);
    expect(update([code(1, "a", 45, 45)], 10)).toEqual(["a"]);
    expect(update([code(1, "a", 46, 46)], 20)).toEqual([]);
    update([code(1, "a", 0, 0)], 30);
    expect(update([code(1, "a", 45, 45)], 40)).toEqual(["a"]);
  });

  it("fires obscure at a threshold only once enough is covered", () => {
    const update = monitoring({ qr: "obscure", target: "#lamp", threshold: 0.2 });
    expect(update([code(1, "a", 45, 45)], 0)).toEqual([]);
    expect(update([code(1, "a", 50, 50)], 10)).toEqual(["a"]);
  });

  it("fires near within the distance from the element's centre, measured across the scene's width", () => {
    const update = monitoring({ qr: "near", target: "#lamp", within: 5 });
    expect(update([code(1, "a", 70, 55)], 0)).toEqual([]);
    expect(update([code(1, "a", 64, 55)], 10)).toEqual(["a"]);
    const tall = new QrMonitor();
    const watches = [watch({ qr: "near", target: "#lamp", within: 5 })];
    expect(tall.update([code(1, "a", 55, 64)], watches, 0, { aspect: 2, stillWithin: 1 })).toEqual([]);
  });

  it("restarts a still rule's wait when the code moves", () => {
    const update = monitoring({ qr: "obscure", target: "#lamp", forMs: 100, still: true });
    update([code(1, "a", 50, 50)], 0);
    expect(update([code(1, "a", 55, 50)], 90)).toEqual([]);
    expect(update([code(1, "a", 55.5, 50)], 150)).toEqual([]);
    expect(update([code(1, "a", 55.5, 50)], 190)).toEqual(["a"]);
  });

  it("fires reveal as a code stops covering the element, at the default and at a threshold", () => {
    const update = monitoring({ qr: "reveal", target: "#lamp" });
    expect(update([code(1, "a", 45, 45)], 0)).toEqual([]);
    expect(update([code(1, "a", 46, 46)], 10)).toEqual([]);
    expect(update([code(1, "a", 0, 0)], 20)).toEqual(["a"]);
    expect(update([code(1, "a", 0, 0)], 30)).toEqual([]);
    const partly = monitoring({ qr: "reveal", target: "#lamp", threshold: 0.2 });
    partly([code(1, "a", 50, 50)], 0);
    expect(partly([code(1, "a", 45, 45)], 10)).toEqual(["a"]);
  });

  it("fires leave as a code moves beyond within", () => {
    const update = monitoring({ qr: "leave", target: "#lamp", within: 5 });
    expect(update([code(1, "a", 64, 55)], 0)).toEqual([]);
    expect(update([code(1, "a", 70, 55)], 10)).toEqual(["a"]);
  });

  it("fires reveal and leave when a code that held goes", () => {
    const reveal = monitoring({ qr: "reveal", target: "#lamp" });
    reveal([code(1, "a", 50, 50)], 0);
    expect(reveal([], 10)).toEqual(["a"]);
    const leave = monitoring({ qr: "leave", target: "#lamp", within: 5 });
    leave([code(1, "a", 64, 55)], 0);
    expect(leave([], 10)).toEqual(["a"]);
  });

  it("waits forMs before firing an exit, and a return within it calls it off", () => {
    const update = monitoring({ qr: "reveal", target: "#lamp", forMs: 100 });
    update([code(1, "a", 50, 50)], 0);
    expect(update([code(1, "a", 0, 0)], 10)).toEqual([]);
    expect(update([code(1, "a", 50, 50)], 50)).toEqual([]);
    expect(update([code(1, "a", 0, 0)], 60)).toEqual([]);
    expect(update([code(1, "a", 0, 0)], 159)).toEqual([]);
    expect(update([code(1, "a", 0, 0)], 160)).toEqual(["a"]);
  });

  it("doesn't fire an exit for a code that never held", () => {
    const update = monitoring({ qr: "reveal", target: "#lamp" });
    update([code(1, "a", 0, 0)], 0);
    expect(update([], 10)).toEqual([]);
  });

  it("starts afresh for a new run of the scene", () => {
    const monitor = new QrMonitor();
    const trigger: GameQrTrigger = { qr: "appear" };
    expect(monitor.update([code(1, "a")], [{ rule: "r#0", trigger, elements: [] }], 0, MEASURES)).toHaveLength(1);
    expect(monitor.update([code(1, "a")], [{ rule: "r#1", trigger, elements: [] }], 10, MEASURES)).toHaveLength(1);
  });
});

describe("QR triggers when the game loads", () => {
  /** Compiling a game whose challenge has one rule with this trigger. */
  const compiling =
    (on: GameRule["on"], actions: GameRule["do"] = []) =>
    () => {
      const data = game(["game-overview-stages"], [stage("s", [challenge("c")])]);
      data.stages[0].challenges[0].scenes[0].component.rules = [{ on, do: actions }];
      return compileGameRules(data);
    };
  /** A trigger the types wouldn't allow, as game data could give. */
  const invalid = (json: string) => JSON.parse(json) as GameQrTrigger;

  it("accepts each kind with its settings", () => {
    expect(compiling({ qr: "appear", code: "/^a/i", forMs: 10 })).not.toThrow();
    expect(compiling({ qr: "disappear" })).not.toThrow();
    expect(compiling({ qr: "obscure", target: "#a", threshold: 0.5, still: true })).not.toThrow();
    expect(compiling({ qr: "near", target: "#a", within: 5, still: true }, [{ despawn: "event" }])).not.toThrow();
    expect(compiling({ qr: "reveal", target: "#a", threshold: 0.5, forMs: 10 })).not.toThrow();
    expect(compiling({ qr: "leave", target: "#a", within: 5 }, [{ despawn: "event" }])).not.toThrow();
  });

  it.each<[string, GameQrTrigger, RegExp]>([
    ["an unknown kind", invalid('{"qr":"wave"}'), /\.qr: wave there is no QR trigger "wave"/],
    ["a bad pattern", { qr: "appear", code: "/(/" }, /\.code: /],
    ["a negative forMs", { qr: "appear", forMs: -1 }, /\.forMs: appear a duration can't be negative/],
    ["obscure without a target", { qr: "obscure" }, /\.target: obscure needs a target/],
    ["appear with a target", { qr: "appear", target: "#a" }, /\.target: appear can't have a target/],
    ["near without within", { qr: "near", target: "#a" }, /\.within: near needs within/],
    ["a threshold over 1", { qr: "obscure", target: "#a", threshold: 2 }, /\.threshold: obscure must be between/],
    ["a threshold on near", { qr: "near", target: "#a", within: 1, threshold: 0.5 }, /only obscure and reveal can/],
    ["a threshold on leave", { qr: "leave", target: "#a", within: 1, threshold: 0.5 }, /only obscure and reveal can/],
    ["leave without within", { qr: "leave", target: "#a" }, /\.within: leave needs within/],
    ["reveal without a target", { qr: "reveal" }, /\.target: reveal needs a target/],
    ["reveal kept still", { qr: "reveal", target: "#a", still: true }, /\.still: reveal only obscure and near/],
    ["appear kept still", { qr: "appear", still: true }, /\.still: appear only obscure and near can be still/],
  ])("rejects %s", (_, on, error) => {
    expect(compiling(on)).toThrow(error);
  });

  it("rejects targeting the event's element from appear, which has none", () => {
    expect(compiling({ qr: "appear" }, [{ despawn: "event" }])).toThrow(/a qr appear rule fires for no element/);
  });
});
