import { act, renderHook } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { enterStage } from "../src/components/core/logic/GameClickUtils";
import { templateMessages } from "../src/components/core/logic/TemplateChecks";
import { useSceneVideos } from "../src/components/core/video/SceneVideosHook";
import { DEBUG_CONTROLS_ATTRIBUTE, keepDebugControls } from "../src/components/core/video/VideoElements";
import { createBlankGameState, type GameState } from "../src/entities/state/GameState";
import { playerExtremes, toGameSnapshot } from "../src/entities/state/GameSnapshot";
import { challenge, game, stage } from "./data/GameBuilders";

const SCOPE = "challenge:one:a:challenge-in-progress";
const data = game(["game-overview-title"], [stage("one", [challenge("a")])], {
  sequential: false,
  autoAdvanceStages: false,
});

/** The playback a jsdom video doesn't have, settable by the test. */
interface Playback {
  currentTime: number;
  duration: number;
  paused: boolean;
  ended: boolean;
  readyState: number;
}

/** Adds a video to a scene root on the page, with playback the test drives, and `play` that starts it. */
const addVideo = (attributes: Record<string, string>): { video: HTMLVideoElement; playback: Playback } => {
  const root = document.createElement("div");
  root.dataset.sceneScope = SCOPE;
  const video = document.createElement("video");
  Object.entries(attributes).forEach(([name, value]) => video.setAttribute(name, value));
  const playback: Playback = { currentTime: 0, duration: 8, paused: true, ended: false, readyState: 0 };
  (Object.keys(playback) as (keyof Playback)[]).forEach((key) =>
    Object.defineProperty(video, key, {
      get: () => playback[key],
      set: (value: number) => Object.assign(playback, { [key]: value }),
    }),
  );
  video.play = vi.fn(async () => {
    playback.paused = false;
    video.dispatchEvent(new Event("play"));
  });
  video.pause = vi.fn();
  video.load = vi.fn();
  root.append(video);
  document.body.append(root);
  return { video, playback };
};

/** Runs the hook over a game in stage one, returning the latest state. */
const setup = (debug = false) =>
  renderHook(
    ({ on }) => {
      const [state, setState] = useState<GameState>(enterStage(createBlankGameState(data), "one")!);
      useSceneVideos(on, setState);
      return state;
    },
    { initialProps: { on: debug } },
  );

/** Fires a media event on a video, as the browser would. */
const fire = (video: HTMLVideoElement, type: string) => act(() => void video.dispatchEvent(new Event(type)));

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe("useSceneVideos", () => {
  it("starts a video where and when its attributes say, once it has loaded", () => {
    setup();
    const { video, playback } = addVideo({ id: "v", "data-video-start": "2", "data-video-delay": "500" });
    playback.readyState = 1;
    fire(video, "loadedmetadata");
    expect(playback.currentTime).toBe(2);
    act(() => vi.advanceTimersByTime(499));
    expect(video.play).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(video.play).toHaveBeenCalledOnce();
  });

  it("keeps a video's state in the session by id, for rules to read as game.videos", () => {
    const { result } = setup();
    const { video, playback } = addVideo({ id: "v" });
    Object.assign(playback, { readyState: 4, paused: false, currentTime: 2.34 });
    fire(video, "timeupdate");
    expect(toGameSnapshot("g", result.current).videos.v).toEqual({
      time: 2.3,
      duration: 8,
      playing: true,
      ended: false,
      loaded: true,
    });
    const before = result.current;
    fire(video, "timeupdate");
    expect(result.current).toBe(before); // nothing changed, so no new state
  });

  it("completes its challenge when a video marked to do so ends", () => {
    const { result } = setup();
    const { video, playback } = addVideo({ id: "v", "data-video-completes-scene": "" });
    Object.assign(playback, { ended: true, currentTime: 8 });
    fire(video, "ended");
    expect(result.current.stages[0].challengeStates[0].succeeded).toBe(true);
  });

  it("shows controls in debug mode, and takes off only those it added", () => {
    const { rerender } = setup(true);
    const added = addVideo({ id: "added" }).video;
    const authored = addVideo({ id: "authored", controls: "" }).video;
    fire(added, "loadstart");
    expect(added.controls).toBe(true);
    expect(keepDebugControls("controls", added, "remove")).toBe(false);
    rerender({ on: false });
    expect(added.controls).toBe(false);
    expect(added.hasAttribute(DEBUG_CONTROLS_ATTRIBUTE)).toBe(false);
    expect(authored.controls).toBe(true);
  });

  it("releases a video that leaves the page, and forgets its state", async () => {
    const { result } = setup();
    const { video, playback } = addVideo({ id: "v", src: "/v.mp4" });
    playback.readyState = 1;
    fire(video, "loadedmetadata");
    expect(result.current.session.videos.v).toBeDefined();
    await act(async () => video.parentElement!.remove());
    expect(video.pause).toHaveBeenCalled();
    expect(video.hasAttribute("src")).toBe(false);
    expect(video.load).toHaveBeenCalled();
    expect(result.current.session.videos.v).toBeUndefined();
  });
});

describe("video templates", () => {
  it("warns of a video showing its controls", () => {
    expect(templateMessages('<video id="v" controls src="x"></video>', false).warnings).toHaveLength(1);
    expect(templateMessages('<video id="v" src="x"></video><input controls>', false).warnings).toEqual([]);
  });
});

describe("playerExtremes", () => {
  it("gives the players' furthest positions, and nothing without any", () => {
    expect(
      playerExtremes({
        1: { x: 10, y: 70 },
        2: { x: 60, y: 90 },
      }),
    ).toEqual({ rearmostY: 70, frontmostY: 90, leftmostX: 10, rightmostX: 60 });
    expect(playerExtremes({ 1: { x: 5, y: 6 } })).toEqual({ rearmostY: 6, frontmostY: 6, leftmostX: 5, rightmostX: 5 });
    expect(playerExtremes({})).toEqual({});
  });
});
