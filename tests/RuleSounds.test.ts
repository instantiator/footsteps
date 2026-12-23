import { afterEach, describe, expect, it, vi } from "vitest";
import { clipAudio } from "../src/components/core/sfx/AudioUtils";
import { playRuleSound, stopRuleSound } from "../src/components/core/sfx/RuleSounds";
import { stubMediaPlayback } from "./helpers/media";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("clipAudio", () => {
  it("starts at its start, and at its stop pauses and ends, as at the sound's end", () => {
    vi.useFakeTimers();
    const { pause } = stubMediaPlayback();
    const audio = new Audio("talk.mp3");
    const ended = vi.fn();
    audio.addEventListener("ended", ended);
    clipAudio(audio, { start: 2, stop: 3 });
    expect(audio.currentTime).toBe(2);

    audio.dispatchEvent(new Event("playing"));
    vi.advanceTimersByTime(1000); // not there yet, as it hasn't played on: it waits again
    expect(ended).not.toHaveBeenCalled();
    audio.currentTime = 3;
    vi.advanceTimersByTime(1000);
    expect(pause).toHaveBeenCalled();
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it("waits no longer while paused", () => {
    vi.useFakeTimers();
    stubMediaPlayback();
    const audio = new Audio("talk.mp3");
    const ended = vi.fn();
    audio.addEventListener("ended", ended);
    clipAudio(audio, { stop: 1 });
    audio.dispatchEvent(new Event("playing"));
    audio.dispatchEvent(new Event("pause"));
    audio.currentTime = 1;
    vi.advanceTimersByTime(2000);
    expect(ended).not.toHaveBeenCalled();
  });
});

describe("rule sounds", () => {
  /** Plays a rule's sound, returning the element playing it and its end. */
  const play = async (
    sound: string,
    options: { start?: number; stopWithScene?: boolean; loop?: boolean; fadeInMs?: number } = {},
    shown = () => true,
  ) => {
    const { play: played } = stubMediaPlayback();
    const end = vi.fn();
    await playRuleSound({ sound, ...options }, `${sound}.mp3`, end, shown);
    return { audio: played.mock.contexts.at(-1) as HTMLAudioElement, end };
  };

  it("plays from its start, and stopSound stops its resource's sounds, ending each, and no others", async () => {
    const first = await play("voice", { start: 4 });
    const second = await play("voice");
    const other = await play("music");
    expect(first.audio.currentTime).toBe(4);
    stopRuleSound("voice");
    expect([first.end, second.end].map((end) => end.mock.calls.length)).toEqual([1, 1]);
    expect(other.end).not.toHaveBeenCalled();
    stopRuleSound("voice"); // they've gone
    expect(first.end).toHaveBeenCalledTimes(1);
  });

  it("stops a sound that stops with its scene once the scene closes", async () => {
    let open = true;
    const { audio, end } = await play("voice", { stopWithScene: true }, () => open);
    audio.dispatchEvent(new Event("timeupdate"));
    expect(end).not.toHaveBeenCalled();
    open = false;
    audio.dispatchEvent(new Event("timeupdate"));
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("loops until stopped, its action not ending at its end", async () => {
    const { audio, end } = await play("ringer", { loop: true });
    expect(audio.loop).toBe(true);
    stopRuleSound("ringer");
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("fades in from silence as it starts", async () => {
    vi.useFakeTimers();
    const { audio } = await play("rocket", { fadeInMs: 1000 });
    expect(audio.volume).toBe(0);
    vi.advanceTimersByTime(500);
    expect(audio.volume).toBeCloseTo(0.5, 1);
    vi.advanceTimersByTime(600);
    expect(audio.volume).toBe(1);
  });

  it("fades out before stopping when stopped with a fade, ending only once silent", async () => {
    vi.useFakeTimers();
    const { audio, end } = await play("rocket");
    stopRuleSound("rocket", 1000);
    vi.advanceTimersByTime(500);
    expect(audio.volume).toBeCloseTo(0.5, 1);
    expect(end).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(audio.volume).toBe(0);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("finishes fading out after its scene closes, though it stops with its scene", async () => {
    vi.useFakeTimers();
    let open = true;
    const { audio, end } = await play("music", { stopWithScene: true }, () => open);
    stopRuleSound("music", 1000);
    open = false;
    audio.dispatchEvent(new Event("timeupdate"));
    vi.advanceTimersByTime(500);
    expect(end).not.toHaveBeenCalled();
    expect(audio.volume).toBeCloseTo(0.5, 1);
    await vi.advanceTimersByTimeAsync(600);
    expect(end).toHaveBeenCalledTimes(1);
  });

  it("does nothing when stopping, with a fade, a sound that isn't playing", () => {
    expect(() => stopRuleSound("silence", 1000)).not.toThrow();
  });

  it("ends at once when its sound won't play", async () => {
    vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValue(new Error("blocked"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const end = vi.fn();
    await playRuleSound({ sound: "voice" }, "voice.mp3", end, () => true);
    expect(end).toHaveBeenCalled();
    expect(warn).toHaveBeenCalled();
  });
});
