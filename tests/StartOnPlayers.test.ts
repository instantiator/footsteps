import { describe, expect, it, vi } from "vitest";
import { startOnPlayers } from "../src/components/core/effects/GameEffectsHook";
import type { PlayerEffectRun } from "../src/components/core/effects/PlayerEffects";
import { NO_EVENT } from "../src/components/core/logic/RuleActions";

/** Two players' wrappers, whose effects the test ends one at a time. */
const wrappers = [document.createElement("div"), document.createElement("div")];

/** Stands in for the players' effects: starts on both, and keeps the run so the test can end each one. */
const twoPlayers = () => {
  const runs: PlayerEffectRun[] = [];
  return {
    runs,
    play: (_effect: unknown, run: PlayerEffectRun) => {
      runs.push(run);
      return wrappers.length;
    },
  };
};

const RUN = { scope: "s", event: NO_EVENT, where: "w", reducedMotion: false, safeMotion: false, find: () => undefined };

describe("startOnPlayers", () => {
  it("ends an effect on several players once every one of theirs has ended, announcing each", () => {
    const players = twoPlayers();
    const settle = vi.fn();
    const announce = vi.fn();
    startOnPlayers({ effect: "player-fall" }, { ...RUN, announce }, settle, players);
    players.runs[0].onEnd(wrappers[0]);
    expect(announce).toHaveBeenCalledWith(wrappers[0]);
    expect(settle).not.toHaveBeenCalled();
    players.runs[0].onEnd(wrappers[1]);
    expect(settle).toHaveBeenCalledExactlyOnceWith(wrappers[1]);
  });

  it("counts a player's effect cut short as ended", () => {
    const players = twoPlayers();
    const settle = vi.fn();
    startOnPlayers({ effect: "player-fall" }, { ...RUN, announce: vi.fn() }, settle, players);
    players.runs[0].onCancel?.(wrappers[0]);
    players.runs[0].onEnd(wrappers[1]);
    expect(settle).toHaveBeenCalledOnce();
  });

  it("ends at once with no players to follow, or none chosen", () => {
    const settle = vi.fn();
    startOnPlayers({ effect: "player-fall" }, { ...RUN, announce: vi.fn() }, settle, undefined);
    expect(settle).toHaveBeenCalledOnce();
  });
});
