import { afterEach, describe, expect, it, vi } from "vitest";
import { compileGameRules } from "../src/components/core/logic/GameRuleCompile";
import { mediaReady, runMediaAction, skippedTo } from "../src/components/core/video/MediaActions";
import { stopDisconnected, stopSpeakingIn } from "../src/components/core/scene/Caricature";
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
  runMediaAction({ scope: SCOPE, action, where: "rule" }, settle, { cache, resources: { talk: "talk.wav" } });
  return settle;
};

/** A caricature in the scene, with a part. */
const sceneCaricature = (id = "alien"): HTMLElement => {
  const root = document.createElement("div");
  root.dataset.sceneScope = SCOPE;
  root.innerHTML = `<div id="${id}" data-caricature><img data-role="torso" /></div>`;
  document.body.append(root);
  return root.querySelector<HTMLElement>(`#${id}`)!;
};

/** Stands in for playing sounds, keeping each one asked to play, or failing them all with `error`. */
const fakeAudio = (error?: Error) => {
  const played: HTMLMediaElement[] = [];
  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function (this: HTMLMediaElement) {
    played.push(this);
    return error ? Promise.reject(error) : Promise.resolve();
  });
  const pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  return { played, pause };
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

/** Runs a speak on the scene, returning the spy told once it has been said. */
const speak = (action: GameMediaAction) => {
  const onSpoken = vi.fn();
  runMediaAction({ scope: SCOPE, action, where: "rule" }, () => {}, {
    cache: undefined,
    resources: { talk: "talk.wav" },
    onSpoken,
  });
  return onSpoken;
};

describe("a speech said to its end", () => {
  it("is told once its sound ends", () => {
    const { played } = fakeAudio();
    sceneCaricature();
    const onSpoken = speak({ speak: "#alien", audio: "talk" });
    expect(onSpoken).not.toHaveBeenCalled();
    played[0].dispatchEvent(new Event("ended"));
    expect(onSpoken).toHaveBeenCalledTimes(1);
  });

  it("isn't told of a speech stopped part-way, or whose sound fails", () => {
    const { played } = fakeAudio();
    sceneCaricature();
    const stopped = speak({ speak: "#alien", audio: "talk" });
    run({ stopSpeaking: "#alien" });
    const failed = speak({ speak: "#alien", audio: "talk" });
    played[1].dispatchEvent(new Event("error"));
    expect(stopped).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
  });

  it("isn't told of a sound that won't play", async () => {
    fakeAudio(new Error("NotAllowedError"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const alien = sceneCaricature();
    const onSpoken = speak({ speak: "#alien", audio: "talk" });
    await vi.waitFor(() => expect(alien).not.toHaveAttribute("data-speaking"));
    expect(onSpoken).not.toHaveBeenCalled();
  });

  it("is told at once with no sound, but not when the caricature was already speaking", () => {
    fakeAudio();
    sceneCaricature();
    expect(speak({ speak: "#alien" })).toHaveBeenCalledTimes(1);
    expect(speak({ speak: "#alien" })).not.toHaveBeenCalled();
  });
});

describe("caricature speech", () => {
  it("speaks while its sound plays, then stops and ends", () => {
    const { played } = fakeAudio();
    const alien = sceneCaricature();
    const settle = run({ speak: "#alien", audio: "talk" });
    expect(alien).toHaveAttribute("data-speaking");
    expect(played[0].src).toMatch(/talk\.wav$/);
    expect(settle).not.toHaveBeenCalled();
    played[0].dispatchEvent(new Event("ended"));
    expect(alien).not.toHaveAttribute("data-speaking");
    expect(settle).toHaveBeenCalledTimes(1);
  });

  it("leaves a caricature already speaking as it is, and ends at once", () => {
    const { played } = fakeAudio();
    sceneCaricature();
    run({ speak: "#alien", audio: "talk" });
    expect(run({ speak: "#alien", audio: "talk" })).toHaveBeenCalled();
    expect(played).toHaveLength(1);
  });

  it("stops speaking on stopSpeaking, pausing the sound and ending the speak it cut short", () => {
    const { pause } = fakeAudio();
    const alien = sceneCaricature();
    const speak = run({ speak: "#alien", audio: "talk" });
    expect(run({ stopSpeaking: "#alien" })).toHaveBeenCalled();
    expect(alien).not.toHaveAttribute("data-speaking");
    expect(pause).toHaveBeenCalled();
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it("stops and ends when its sound won't play, saying why", async () => {
    fakeAudio(new Error("NotAllowedError"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const alien = sceneCaricature();
    const settle = run({ speak: "#alien", audio: "talk" });
    await vi.waitFor(() => expect(settle).toHaveBeenCalled());
    expect(alien).not.toHaveAttribute("data-speaking");
    expect(warn.mock.calls[0][0]).toMatch(/"talk" didn't play/);
  });

  it("stops when its caricature has gone with its scene", () => {
    const { played, pause } = fakeAudio();
    const alien = sceneCaricature();
    const settle = run({ speak: "#alien", audio: "talk" });
    played[0].dispatchEvent(new Event("timeupdate"));
    expect(settle).not.toHaveBeenCalled();
    alien.remove();
    played[0].dispatchEvent(new Event("timeupdate"));
    expect(pause).toHaveBeenCalled();
    expect(settle).toHaveBeenCalledTimes(1);
  });

  it("without a sound, speaks until stopped, ending at once", () => {
    const alien = sceneCaricature();
    expect(run({ speak: "#alien" })).toHaveBeenCalled();
    expect(alien).toHaveAttribute("data-speaking");
    run({ stopSpeaking: "#alien" });
    expect(alien).not.toHaveAttribute("data-speaking");
  });

  it("says only its audio's range, ending at the stop", async () => {
    vi.useFakeTimers();
    const { played } = fakeAudio();
    sceneCaricature();
    const settle = run({ speak: "#alien", audio: "talk", audioStart: 1, audioStop: 2 });
    expect(played[0].currentTime).toBe(1);
    played[0].dispatchEvent(new Event("playing"));
    played[0].currentTime = 2;
    vi.advanceTimersByTime(1000);
    expect(settle).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("pauses and resumes speaking and its sound, each ending at once, and the speak once its sound ends", () => {
    const { played, pause } = fakeAudio();
    const alien = sceneCaricature();
    const speak = run({ speak: "#alien", audio: "talk" });
    expect(run({ pauseSpeaking: "#alien" })).toHaveBeenCalled();
    expect(alien).toHaveAttribute("data-speaking", "paused");
    expect(pause).toHaveBeenCalledTimes(1);
    run({ pauseSpeaking: "#alien" }); // already paused
    expect(pause).toHaveBeenCalledTimes(1);
    expect(run({ resumeSpeaking: "#alien" })).toHaveBeenCalled();
    expect(alien).toHaveAttribute("data-speaking", "");
    expect(played).toHaveLength(2); // the same sound, played on from where it paused
    expect(played[1]).toBe(played[0]);
    expect(speak).not.toHaveBeenCalled();
    played[0].dispatchEvent(new Event("ended"));
    expect(speak).toHaveBeenCalledTimes(1);
  });

  it("neither pauses nor resumes a caricature that isn't speaking", () => {
    const alien = sceneCaricature();
    run({ pauseSpeaking: "#alien" });
    run({ resumeSpeaking: "#alien" });
    expect(alien).not.toHaveAttribute("data-speaking");
  });

  it("stops paused speech once its caricature leaves the page, or its template closes", () => {
    fakeAudio();
    const [alien, other] = [sceneCaricature(), sceneCaricature("other")];
    const [first, second] = [run({ speak: "#alien", audio: "talk" }), run({ speak: "#other", audio: "talk" })];
    run({ pauseSpeaking: "#alien, #other" });
    alien.remove();
    stopDisconnected();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
    stopSpeakingIn(document.body);
    expect(other).not.toHaveAttribute("data-speaking");
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("warns of a selector matching no caricature, and ends", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    sceneVideo();
    expect(run({ speak: "#film", audio: "talk" })).toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith('rule: "#film" matches no caricature in the scene');
  });
});

describe("mediaReady", () => {
  it("waits for a video action's videos to render, as a scene's run reaches the screen before its content", () => {
    expect(mediaReady(SCOPE, { play: "#film" })).toBe(false);
    sceneVideo();
    expect(mediaReady(SCOPE, { play: "#film" })).toBe(true);
    expect(mediaReady(SCOPE, { load: "film" })).toBe(true);
    expect(mediaReady(SCOPE, { speak: "#alien" })).toBe(false);
    sceneCaricature();
    expect(mediaReady(SCOPE, { stopSpeaking: "#alien" })).toBe(true);
    expect(mediaReady(SCOPE, { resumeSpeaking: "#alien" })).toBe(true);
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

  it("accepts a range of a sound to play, or say, and stopping a sound, and rejects ranges that can't play", () => {
    const actions = [
      { sound: "film", start: 1, stop: 2 },
      { speak: "#alien", audio: "film", audioStart: 0.5, audioStop: 1.5 },
      { stopSound: "film" },
    ];
    expect(compile({ on: { start: true }, do: actions })).not.toThrow();
    expect(compile({ on: { start: true }, do: [{ stopSound: "nope" }] })).toThrow(
      'there is no resource "nope" to stop',
    );
    expect(compile({ on: { start: true }, do: [{ sound: "film", start: -1 }] })).toThrow("before its beginning");
    expect(compile({ on: { start: true }, do: [{ sound: "film", start: 2, stop: 2 }] })).toThrow(
      "stop after it starts",
    );
    expect(compile({ on: { start: true }, do: [{ speak: "#alien", audio: "film", audioStop: 0 }] })).toThrow(
      "stop after it starts",
    );
  });

  it("accepts a looping sound with fades, and rejects a looped range or a negative fade", () => {
    const actions = [
      { sound: "film", loop: true, fadeInMs: 500 },
      { stopSound: "film", fadeMs: 1000 },
    ];
    expect(compile({ on: { start: true }, do: actions })).not.toThrow();
    expect(compile({ on: { start: true }, do: [{ sound: "film", loop: true, start: 1 }] })).toThrow(
      "a looping sound can't have a start or stop",
    );
    expect(compile({ on: { start: true }, do: [{ sound: "film", fadeInMs: -1 }] })).toThrow(
      "fadeInMs can't be negative",
    );
    expect(compile({ on: { start: true }, do: [{ stopSound: "film", fadeMs: -1 }] })).toThrow(
      "fadeMs can't be negative",
    );
  });

  it("accepts caricature speech, and rejects an unknown sound or a bad selector", () => {
    expect(
      compile({ on: { start: true }, do: [{ speak: "#alien", audio: "film" }, { stopSpeaking: "#alien" }] }),
    ).not.toThrow();
    expect(compile({ on: { start: true }, do: [{ speak: "#alien", audio: "nope" }] })).toThrow(
      'there is no resource "nope" to play',
    );
    expect(compile({ on: { start: true }, do: [{ stopSpeaking: "#[" }] })).toThrow("not a valid CSS selector");
    expect(
      compile({ on: { start: true }, do: [{ pauseSpeaking: "#alien" }, { resumeSpeaking: "#alien" }] }),
    ).not.toThrow();
    expect(compile({ on: { start: true }, do: [{ resumeSpeaking: "#[" }] })).toThrow("not a valid CSS selector");
  });
});
