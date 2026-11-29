import { afterEach, describe, expect, it, vi } from "vitest";
import { compileGameRules } from "../src/components/core/logic/GameRuleCompile";
import { mediaReady, runMediaAction, skippedTo } from "../src/components/core/video/MediaActions";
import type { GameRule } from "../src/entities/data/scenes/GameSceneData";
import type { GameMediaAction } from "../src/entities/data/scenes/GameVideoData";
import { ResourceCache } from "../src/providers/ResourceCache";
import { challenge, game, stage } from "./data/GameBuilders";

const SCOPE = "challenge:s1:c1:challenge-in-progress";

/** A video in the scene, whose `play` resolves and `pause` is a spy. */
const sceneVideo = (id = "film"): HTMLVideoElement => {
  const root = document.createElement("div");
  root.dataset.sceneScope = SCOPE;
  const video = document.createElement("video");
  video.id = id;
  video.play = vi.fn(async () => {});
  video.pause = vi.fn();
  root.append(video);
  document.body.append(root);
  return video;
};

/** Runs an action on the scene, returning the spy its end is reported to. */
const run = (action: GameMediaAction, cache?: ResourceCache) => {
  const settle = vi.fn();
  runMediaAction({ scope: SCOPE, action, where: "rule" }, settle, cache);
  return settle;
};

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("runMediaAction", () => {
  it("plays from a point, ending when the video ends", () => {
    const video = sceneVideo();
    const settle = run({ play: "#film", from: 3 });
    expect(video.currentTime).toBe(3);
    expect(video.play).toHaveBeenCalled();
    expect(settle).not.toHaveBeenCalled();
    video.dispatchEvent(new Event("ended"));
    expect(settle).toHaveBeenCalledWith(video);
  });

  it("ends a play at once when the video won't play, saying why", async () => {
    const video = sceneVideo();
    video.play = vi.fn(async () => Promise.reject(new Error("NotAllowedError")));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const settle = run({ resume: "#film" });
    await vi.waitFor(() => expect(settle).toHaveBeenCalled());
    expect(warn.mock.calls[0][0]).toMatch(/needs muted/);
  });

  it("pauses and seeks at once, a seek that skips its passes noting where it left the video", () => {
    const video = sceneVideo();
    expect(run({ pause: "#film" })).toHaveBeenCalled();
    expect(video.pause).toHaveBeenCalled();
    expect(run({ seek: "#film", to: 5, skipPasses: true })).toHaveBeenCalled();
    expect([video.currentTime, skippedTo.get(video)]).toEqual([5, 5]);
    run({ seek: "#film", to: 6 });
    expect(skippedTo.get(video)).toBe(5); // a plain seek doesn't move it on
  });

  it("warns of a selector matching no video, and ends", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(run({ play: "#nothing" })).toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('rule: "#nothing" matches no video in the scene');
  });

  it("loads a resource into the cache, ending once it is in, and unloads it", async () => {
    const cache = new ResourceCache({ film: { url: "/film.mp4" } }, undefined);
    const blob = vi.spyOn(cache, "blob").mockResolvedValue(new Blob());
    const forget = vi.spyOn(cache, "forget");
    const settle = run({ load: "film" }, cache);
    await vi.waitFor(() => expect(settle).toHaveBeenCalled());
    expect(blob).toHaveBeenCalledWith("film");
    expect(run({ unload: "film" }, cache)).toHaveBeenCalled();
    expect(forget).toHaveBeenCalledWith("film");
  });
});

describe("mediaReady", () => {
  it("waits for a video action's videos to render, as a scene's run reaches the screen before its content", () => {
    expect(mediaReady(SCOPE, { play: "#film" })).toBe(false);
    sceneVideo();
    expect(mediaReady(SCOPE, { play: "#film" })).toBe(true);
    expect(mediaReady(SCOPE, { load: "film" })).toBe(true);
  });
});

describe("compiling video rules", () => {
  /** Compiles a game whose only challenge has the rule. */
  const compile = (rule: GameRule) => {
    const data = game(["game-overview-stages"], [stage("s1", [challenge("c1")])]);
    data.resources = { film: { type: "local", target: "film.mp4" } };
    data.stages[0].challenges[0].scenes[0].component.rules = [rule];
    return () => compileGameRules(data);
  };

  it("accepts video actions and a passes trigger", () => {
    expect(compile({ on: { video: "#film", passes: 2 }, do: [{ pause: "#film" }, { load: "film" }] })).not.toThrow();
  });

  it("rejects an unknown resource, a negative point, and a bad selector", () => {
    expect(compile({ on: { start: true }, do: [{ load: "nope" }] })).toThrow('there is no resource "nope"');
    expect(compile({ on: { start: true }, do: [{ seek: "#film", to: -1 }] })).toThrow("can't be negative");
    expect(compile({ on: { video: "#film", passes: -1 }, do: [] })).toThrow("can't be negative");
    expect(compile({ on: { start: true }, do: [{ play: "#[" }] })).toThrow("not a valid CSS selector");
  });
});
