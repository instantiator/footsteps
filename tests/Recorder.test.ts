import { strFromU8, unzipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_APP_CONFIG } from "../src/config/AppConfig";
import { Recorder, type FrameToRecord } from "../src/debug/Recorder";
import { RECORDING_JSON, type Recording } from "../src/debug/RecordingFormat";
import { noKeyPoints } from "../src/vision/VisionTypes";
import { FakeVideo } from "./data/FakeVideo";

const CONTEXT = { config: DEFAULT_APP_CONFIG };

/** A 2×2 frame with one person, whose mask and strays are given. */
const frameAt = (timestamp: number, mask = [1, 1, 0, 0], strays?: number[]): FrameToRecord => ({
  timestamp,
  inferenceMs: 20,
  detected: {
    width: 2,
    height: 2,
    timestamp,
    people: [
      {
        id: 7,
        mask: new Uint8Array(mask),
        keyPoints: noKeyPoints(),
        scale: 3,
        strays: strays && new Uint8Array(strays),
      },
    ],
  },
  players: [{ id: 1, number: 1, role: "player", offBy: 0, keyPoints: noKeyPoints() }],
  states: { 1: "active", 2: "removed" },
});

describe("Recorder", () => {
  let now = 0;
  let video: FakeVideo;
  let recorder: Recorder;

  beforeEach(() => {
    vi.useFakeTimers();
    now = 1000;
    video = new FakeVideo();
    recorder = new Recorder({ maxMs: 60_000, now: () => now });
  });
  afterEach(() => vi.useRealTimers());

  const unzipped = async () => unzipSync(new Uint8Array(await (await recorder.zip())!.arrayBuffer()));
  const recordingIn = (files: Record<string, Uint8Array>): Recording => JSON.parse(strFromU8(files[RECORDING_JSON]));

  it("zips the video, each frame's masks, and the frames timed from the video's start", async () => {
    recorder.start(video, CONTEXT);
    recorder.addFrame(frameAt(1040, [1, 0, 0, 1], [0, 1, 0, 0]));
    recorder.addFrame(frameAt(1080));
    await recorder.stop();

    const files = await unzipped();
    const recording = recordingIn(files);
    expect(recording.video).toBe("video.webm");
    expect([...files["video.webm"]]).toEqual([1, 2, 3]);
    expect(recording.frames.map(({ index, videoMs }) => [index, videoMs])).toEqual([
      [0, 40],
      [1, 80],
    ]);
    const [first, second] = recording.frames;
    expect([...files[first.detected[0].mask]]).toEqual([1, 0, 0, 1]);
    expect([...files[first.detected[0].strays!]]).toEqual([0, 1, 0, 0]);
    expect(second.detected[0].strays).toBeUndefined();
    expect(first.players[0]).toMatchObject({ id: 1, role: "player" });
    expect(first.states).toEqual({ 1: "active", 2: "removed" });
    expect(recording.config.recordingMaxSeconds).toBe(DEFAULT_APP_CONFIG.recordingMaxSeconds);
  });

  it("keeps the model's picture for a frame given one, stored as a JPEG, and none for a frame without", async () => {
    recorder.start(video, CONTEXT);
    recorder.addInput(1040, Promise.resolve(new Blob([new Uint8Array([0xff, 0xd8, 9])], { type: "image/jpeg" })));
    recorder.addFrame(frameAt(1040));
    recorder.addFrame(frameAt(1080));
    await recorder.stop();

    const files = await unzipped();
    const [first, second] = recordingIn(files).frames;
    expect(first.input).toBe("inputs/000000.jpg");
    expect([...files["inputs/000000.jpg"]]).toEqual([0xff, 0xd8, 9]);
    expect(second.input).toBeUndefined();
  });

  it("ignores a picture given while it isn't recording", async () => {
    recorder.addInput(1040, Promise.resolve(new Blob([new Uint8Array([1])])));
    recorder.start(video, CONTEXT);
    recorder.addFrame(frameAt(1040));
    await recorder.stop();
    expect(recordingIn(await unzipped()).frames[0].input).toBeUndefined();
  });

  it("notes the scenes showing as it starts, and each change while it runs, timed from the video's start", async () => {
    const [title, pits] = [
      { game: "demo", scenes: '{"overview":"title"}' },
      { game: "demo", scenes: '{"stage":"pits"}' },
    ];
    recorder.setScene(title);
    recorder.start(video, CONTEXT);
    now = 1500;
    recorder.setScene(pits);
    await recorder.stop();
    recorder.setScene(title);

    expect(recordingIn(await unzipped()).scenes).toEqual([
      { ...title, fromMs: 0 },
      { ...pits, fromMs: 500 },
    ]);
  });

  it("keeps no frames after it stops", async () => {
    recorder.start(video, CONTEXT);
    recorder.addFrame(frameAt(1010));
    await recorder.stop();
    recorder.addFrame(frameAt(1020));

    expect(recordingIn(await unzipped()).frames.map(({ timestamp }) => timestamp)).toEqual([1010]);
  });

  it("keeps no frame taken before it started, which a slow model finishes after", async () => {
    recorder.start(video, CONTEXT);
    recorder.addFrame(frameAt(250));
    recorder.addFrame(frameAt(1000));
    await recorder.stop();

    expect(recordingIn(await unzipped()).frames.map(({ videoMs }) => videoMs)).toEqual([0]);
  });

  it("holds a stopped recording, and discards it when another starts", async () => {
    recorder.start(video, CONTEXT);
    await recorder.stop();
    expect(recorder.state).toBe("held");

    recorder.start(video, CONTEXT);
    expect(recorder.state).toBe("recording");
    expect(await recorder.zip()).toBeUndefined();
  });

  it("records the screen beside the camera when the source shares it, and zips both", async () => {
    const screen = new FakeVideo();
    recorder.setSource({ video: () => video, describe: () => CONTEXT, screen: async () => screen });
    await recorder.record();
    expect(recorder.state).toBe("recording");
    await recorder.stop();

    const files = await unzipped();
    expect(recordingIn(files).screen).toBe("screen.webm");
    expect([...files["screen.webm"]]).toEqual([1, 2, 3]);
    expect([video.stopped, screen.stopped]).toEqual([1, 1]);
  });

  it("records the camera alone when the screen isn't shared", async () => {
    recorder.setSource({ video: () => video, describe: () => CONTEXT, screen: async () => undefined });
    await recorder.record();
    await recorder.stop();

    const files = await unzipped();
    expect(recordingIn(files).screen).toBeUndefined();
    expect(Object.keys(files).some((name) => name.startsWith("screen."))).toBe(false);
  });

  it("stops the screen's video too when a running recording is discarded", () => {
    const screen = new FakeVideo();
    recorder.start(video, CONTEXT, screen);
    recorder.discard();
    expect([video.stopped, screen.stopped]).toEqual([1, 1]);
  });

  it("discards the recording once downloaded", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    URL.createObjectURL = vi.fn(() => "blob:recording");
    URL.revokeObjectURL = vi.fn();
    recorder.start(video, CONTEXT);
    await recorder.stop();

    await recorder.download();
    expect(click).toHaveBeenCalledOnce();
    expect(recorder.state).toBe("idle");
  });

  it("stops itself at the longest length", async () => {
    const changes = vi.fn();
    recorder.subscribe(changes);
    recorder.start(video, CONTEXT);

    await vi.advanceTimersByTimeAsync(60_000);
    expect(recorder.state).toBe("held");
    expect(video.stopped).toBe(1);
    expect(changes).toHaveBeenCalledTimes(2); // started, stopped
  });

  it("times the recording from its start", () => {
    expect(recorder.elapsedMs).toBe(0);
    recorder.start(video, CONTEXT);
    now += 2500;
    expect(recorder.elapsedMs).toBe(2500);
  });

  it("writes the rules fired while recording, timed from the video's start", async () => {
    const rule = { scope: "s", ruleIndex: 2, on: { start: true as const } };
    recorder.addRules([rule]); // not recording yet
    recorder.start(video, CONTEXT);
    now += 250;
    recorder.addRules([rule]);
    await recorder.stop();
    recorder.addRules([rule]); // held, no longer recording
    expect(recordingIn(await unzipped()).rules).toEqual([{ ...rule, atMs: 250 }]);
  });

  describe("with a countdown", () => {
    beforeEach(() => {
      recorder = new Recorder({ maxMs: 60_000, countdownMs: 3000, now: () => now });
    });

    const pass = async (ms: number) => {
      now += ms;
      await vi.advanceTimersByTimeAsync(ms);
    };

    it("counts down before it records, keeping no frames meanwhile", async () => {
      recorder.setSource({ video: () => video, describe: () => CONTEXT });
      await recorder.record();
      expect(recorder.state).toBe("counting");
      expect(recorder.countdownLeftMs).toBe(3000);
      recorder.addFrame(frameAt(now));
      await pass(1000);
      expect(recorder.countdownLeftMs).toBe(2000);

      await pass(2000);
      expect(recorder.state).toBe("recording");
      recorder.addFrame(frameAt(now + 40));
      await recorder.stop();
      expect(recordingIn(await unzipped()).frames.map(({ videoMs }) => videoMs)).toEqual([40]);
    });

    it("calls off the countdown when stopped, releasing the screen, and never records", async () => {
      const screen = new FakeVideo();
      recorder.setSource({ video: () => video, describe: () => CONTEXT, screen: async () => screen });
      await recorder.record();
      await recorder.stop();
      expect(recorder.state).toBe("idle");
      expect(screen.stopped).toBe(1);
      await pass(5000);
      expect(recorder.state).toBe("idle");
    });

    it("ignores Record again while counting down", async () => {
      recorder.setSource({ video: () => video, describe: () => CONTEXT });
      await recorder.record();
      await pass(1000);
      await recorder.record();
      expect(recorder.countdownLeftMs).toBe(2000);
    });

    it("starts at once with no countdown", async () => {
      recorder = new Recorder({ maxMs: 60_000, countdownMs: 0, now: () => now });
      recorder.setSource({ video: () => video, describe: () => CONTEXT });
      await recorder.record();
      expect(recorder.state).toBe("recording");
    });
  });
});
