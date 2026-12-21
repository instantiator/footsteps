import { act, render, waitFor } from "@testing-library/react";
import type { ComponentProps, ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_CORNERS } from "../src/components/camera/FloorGeometry";
import { positionMapping } from "../src/components/camera/PlayerPosition";
import CharacterCanvas from "../src/components/camera/CharacterCanvas";
import type { PlayerFrame } from "../src/components/camera/PlayerMonitor";
import { PlayerRegistry } from "../src/components/camera/PlayerRegistry";
import type { AppConfig } from "../src/config/AppConfig";
import AppConfigProvider from "../src/providers/AppConfigProvider";
import { PlayerRegistryContext } from "../src/providers/PlayerRegistryContext";
import { noKeyPoints, type VisionFrame } from "../src/vision/VisionTypes";
import { FakeMediaStream } from "./helpers/media";

/** The mocked vision model: how many people it finds, and what it was asked to do. */
const model = vi.hoisted(() => {
  const load = vi.fn(async () => undefined);
  const detect = vi.fn();
  const dispose = vi.fn();
  const createVisionModel = vi.fn<(config: AppConfig) => object>(() => ({ load, detect, dispose }));
  return { people: 2, load, detect, dispose, createVisionModel };
});

vi.mock("../src/vision/createVisionModel", () => ({ createVisionModel: model.createVisionModel }));

vi.mock("../src/components/camera/DrawPeople", () => ({ drawPeople: vi.fn(async () => undefined) }));

/** Segmented frames waiting for the next animation frame, run by hand so each pass is controlled. */
const queuedFrames = new Map<number, FrameRequestCallback>();
let nextFrameId = 0;

/** Runs the oldest queued animation frame. */
const runNextFrame = () => {
  const [id, callback] = Array.from(queuedFrames.entries())[0];
  queuedFrames.delete(id);
  callback(performance.now());
};

/** A frame of 8px masks: each person is a bottom row with their left foot in the middle of it. */
const fakeFrame = (people: number, timestamp: number): VisionFrame => ({
  width: 8,
  height: 8,
  timestamp,
  people: Array.from({ length: people }, (_, id) => ({
    id,
    mask: new Uint8Array(64).fill(1, 56),
    keyPoints: { ...noKeyPoints(), leftFoot: { x: 4, y: 7 } },
    scale: 1,
  })),
});

const video = document.createElement("video");
const mediaStream = new FakeMediaStream();

/** Renders the canvas with a registry of its own, as a game gives it. */
const renderCanvas = (props: Partial<ComponentProps<typeof CharacterCanvas>> = {}) => {
  const registry = new PlayerRegistry();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <PlayerRegistryContext.Provider value={registry}>{children}</PlayerRegistryContext.Provider>
  );
  return render(<CharacterCanvas video={video} mediaStream={mediaStream} {...props} />, { wrapper });
};

beforeEach(() => {
  model.people = 2;
  model.detect.mockReset();
  model.detect.mockImplementation(async (_source: unknown, timestamp: number) => fakeFrame(model.people, timestamp));
  model.dispose.mockReset();
  model.load.mockClear();
  model.createVisionModel.mockClear();

  queuedFrames.clear();
  nextFrameId = 0;
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.stubGlobal(
    "requestAnimationFrame",
    vi.fn((callback: FrameRequestCallback) => {
      queuedFrames.set(++nextFrameId, callback);
      return nextFrameId;
    }),
  );
  vi.stubGlobal(
    "cancelAnimationFrame",
    vi.fn((id: number) => {
      queuedFrames.delete(id);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A floor whose front edge is the frame's bottom, where the fake people stand. */
const FRAME_FLOOR = {
  backLeft: { x: 0, y: 0.5 },
  backRight: { x: 1, y: 0.5 },
  frontRight: { x: 1, y: 1 },
  frontLeft: { x: 0, y: 1 },
};

describe("CharacterCanvas", () => {
  it("reports one player per person found, with their mask and feet", async () => {
    const onPlayersChange = vi.fn<(players: PlayerFrame[], timestamp: number) => void>();
    renderCanvas({ onPlayersChange });

    await waitFor(() => expect(onPlayersChange).toHaveBeenCalled());

    const [players, timestamp] = onPlayersChange.mock.calls[0];
    expect(players.map((player) => player.id)).toEqual([1, 2]);
    expect(players[0]).toMatchObject({ width: 8, height: 8 });
    expect(players[0].mask).toHaveLength(64);
    expect(players[0].feet?.percent.y).toBeCloseTo(87.5); // the lowest of eight rows
    expect(typeof timestamp).toBe("number");
    expect(model.detect).toHaveBeenCalledTimes(1);
  });

  it("reports where each player stands: % of the scene in 2D, and floor coordinates on a floor", async () => {
    const onPlayersChange = vi.fn<(players: PlayerFrame[], timestamp: number) => void>();
    const { rerender } = renderCanvas({ onPlayersChange });
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalled());
    // The fake mask fills the bottom row: its ground point is the middle of the frame's bottom edge
    expect(onPlayersChange.mock.calls[0][0][0].position).toEqual({ x: 50, y: 100 });

    rerender(
      <CharacterCanvas video={video} mediaStream={mediaStream} onPlayersChange={onPlayersChange} floor={FRAME_FLOOR} />,
    );
    await act(async () => runNextFrame());
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(2));
    const expected = positionMapping(FRAME_FLOOR, false)({ x: 0.5, y: 1 });
    expect(onPlayersChange.mock.calls[1][0][0].position).toEqual(expected);
  });

  it("leaves out people standing off the floor, as spectators", async () => {
    const onPlayersChange = vi.fn<(players: PlayerFrame[], timestamp: number) => void>();
    // The default floor's front edge is above the frame's bottom, where the fake people stand
    renderCanvas({ onPlayersChange, floor: DEFAULT_CORNERS });
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalled());
    expect(onPlayersChange.mock.calls[0][0]).toEqual([]);
  });

  it.each([true, false])("shows the frame-rate readout only when asked (%s)", async (showStats) => {
    const onPlayersChange = vi.fn();
    const { container } = renderCanvas({ onPlayersChange, showStats });
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalled());
    await act(async () => runNextFrame()); // a second frame, so there is an interval to measure

    await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(2));
    expect(container.querySelector("output.vision-stats") !== null).toBe(showStats);
  });

  it("shows the readout from its first measurable frame, however soon after the page opened", async () => {
    let now = 0;
    vi.spyOn(performance, "now").mockImplementation(() => ++now);
    const onPlayersChange = vi.fn();
    const { container } = renderCanvas({ onPlayersChange, showStats: true, showPeople: true });
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalled());
    await act(async () => runNextFrame());

    await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(2));
    expect(container.querySelector("output.vision-stats")).not.toBeNull();
    expect(container.querySelector("output.vision-people")).not.toBeNull();
  });

  it("shows how long each step of a frame took, for the benchmark to read", async () => {
    const onPlayersChange = vi.fn();
    const { container } = renderCanvas({ onPlayersChange, showStats: true });
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalled());
    await act(async () => runNextFrame());

    await waitFor(() => expect(container.querySelector("output.vision-stats")).not.toBeNull());
    const readout = container.querySelector("output.vision-stats")!;
    for (const step of ["inference", "track", "monitor", "draw"]) {
      expect(Number(readout.getAttribute(`data-${step}-ms`))).toBeGreaterThanOrEqual(0);
    }
  });

  it("reports an empty list when nobody is found", async () => {
    model.people = 0;
    const onPlayersChange = vi.fn<(players: PlayerFrame[], timestamp: number) => void>();
    renderCanvas({ onPlayersChange });

    await waitFor(() => expect(onPlayersChange).toHaveBeenCalledWith([], expect.any(Number)));
  });

  it("doesn't report a frozen player for interactions, but keeps their canvas without redrawing it", async () => {
    const registry = new PlayerRegistry();
    const onPlayersChange = vi.fn<(players: PlayerFrame[], timestamp: number) => void>();
    model.people = 1;
    const wrapper = ({ children }: { children: ReactNode }) => (
      <PlayerRegistryContext.Provider value={registry}>{children}</PlayerRegistryContext.Provider>
    );
    const { container } = render(
      <CharacterCanvas video={video} mediaStream={mediaStream} onPlayersChange={onPlayersChange} />,
      { wrapper },
    );
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(1));
    const id = onPlayersChange.mock.calls[0][0][0].id;
    expect(container.querySelector(".player-1")).not.toBeNull();

    registry.freeze(id, "scope");
    await act(async () => runNextFrame());
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(2));
    expect(onPlayersChange.mock.calls[1][0]).toEqual([]);
    expect(container.querySelector(".player-1 canvas")).not.toBeNull();
  });

  it("reports a player the model has lost for a moment as held, where their feet last were", async () => {
    const onPlayersChange = vi.fn<(players: PlayerFrame[], timestamp: number) => void>();
    model.people = 1;
    renderCanvas({ onPlayersChange });
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalled());
    expect(onPlayersChange.mock.calls[0][0][0].held).toBeUndefined();

    model.people = 0; // lost by the model, so held by the tracker
    await act(async () => runNextFrame());
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(2));
    const [held] = onPlayersChange.mock.calls[1][0];
    expect(held.held).toBeDefined();
    expect(held.feet).toMatchObject({ percent: { y: 87.5 } });
  });

  it("skips a frame that fails to be tracked, and carries on with the next", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    model.detect.mockRejectedValueOnce(new Error("WebGL context lost"));
    const onPlayersChange = vi.fn();
    renderCanvas({ onPlayersChange });

    await waitFor(() => expect(queuedFrames.size).toBe(1));
    expect(onPlayersChange).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledTimes(1);

    await act(async () => runNextFrame());
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(1));
  });

  it("stops tracking and disposes the model once on unmount", async () => {
    const onPlayersChange = vi.fn();
    const { unmount } = renderCanvas({ onPlayersChange });
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalled());
    const trackedFrames = model.detect.mock.calls.length;
    expect(queuedFrames.size).toBe(1);

    unmount();

    expect(model.dispose).toHaveBeenCalledTimes(1);
    expect(queuedFrames.size).toBe(0); // the pending frame was cancelled
    expect(model.detect).toHaveBeenCalledTimes(trackedFrames);
  });

  it("cancels the old loop and starts exactly one new one when the mask type changes", async () => {
    const onPlayersChange = vi.fn();
    const { rerender } = renderCanvas({ onPlayersChange, maskType: "binary" });
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(1));
    expect(queuedFrames.size).toBe(1);

    rerender(
      <CharacterCanvas video={video} mediaStream={mediaStream} onPlayersChange={onPlayersChange} maskType="colored" />,
    );
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(2));

    expect(model.createVisionModel).toHaveBeenCalledTimes(1); // the model is not reloaded
    expect(model.dispose).not.toHaveBeenCalled();
    expect(queuedFrames.size).toBe(1); // only the new loop is waiting

    await act(async () => {
      runNextFrame();
    });
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(3));

    // One loop, so one frame's worth of tracking, not two
    expect(model.detect).toHaveBeenCalledTimes(3);
    expect(queuedFrames.size).toBe(1);
  });

  describe("with one canvas per player", () => {
    const canvasCount = (container: HTMLElement) => container.querySelectorAll("canvas").length;

    it("gives a player a canvas like the one rendered, in a wrapper like it", async () => {
      const onPlayersChange = vi.fn();
      const { container } = renderCanvas({ onPlayersChange, className: "silhouette", style: { zIndex: 6 } });
      await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(1));

      const [reference, own] = Array.from(container.querySelectorAll("canvas"));
      expect(canvasCount(container)).toBe(3); // the one rendered, and the two people found
      expect(own.parentElement).toHaveClass("player", "silhouette");
      expect(own.parentElement?.style.zIndex).toBe("6");
      expect([own.width, own.height]).toEqual([reference.width, reference.height]);
    });

    it("keeps only the one rendered when nobody is found", async () => {
      model.people = 0;
      const onPlayersChange = vi.fn();
      const { container } = renderCanvas({ onPlayersChange });
      await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(1));

      expect(canvasCount(container)).toBe(1);
    });

    it("removes players' canvases when the loop stops", async () => {
      const onPlayersChange = vi.fn();
      const { container, rerender } = renderCanvas({ onPlayersChange });
      await waitFor(() => expect(onPlayersChange).toHaveBeenCalledTimes(1));
      expect(canvasCount(container)).toBe(3);

      rerender(<CharacterCanvas video={video} mediaStream={undefined} onPlayersChange={onPlayersChange} />);

      await waitFor(() => expect(canvasCount(container)).toBe(1));
    });
  });

  it("creates the model the app config chooses", async () => {
    const onPlayersChange = vi.fn();
    render(
      <MemoryRouter initialEntries={["/?visionModel=movenet"]}>
        <AppConfigProvider>
          <CharacterCanvas video={video} mediaStream={mediaStream} onPlayersChange={onPlayersChange} />
        </AppConfigProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalled());
    expect(model.createVisionModel).toHaveBeenCalledWith(expect.objectContaining({ visionModel: "movenet" }));
  });

  it("does not use a model that is disposed before it finishes loading", async () => {
    let finishLoading = () => {};
    model.load.mockImplementationOnce(
      () => new Promise<undefined>((resolve) => (finishLoading = () => resolve(undefined))),
    );
    const { unmount } = renderCanvas({ onPlayersChange: vi.fn() });
    await waitFor(() => expect(model.load).toHaveBeenCalled());

    unmount();
    await act(async () => finishLoading());

    expect(model.dispose).toHaveBeenCalledTimes(1);
    expect(model.detect).not.toHaveBeenCalled();
  });

  it("keeps the loaded model when only the debug setting changes", async () => {
    const onPlayersChange = vi.fn();
    const withDebug = (debug: boolean) => (
      <MemoryRouter>
        <AppConfigProvider debug={debug}>
          <CharacterCanvas video={video} mediaStream={mediaStream} onPlayersChange={onPlayersChange} />
        </AppConfigProvider>
      </MemoryRouter>
    );
    const { rerender } = render(withDebug(false));
    await waitFor(() => expect(onPlayersChange).toHaveBeenCalled());

    rerender(withDebug(true));

    expect(model.createVisionModel).toHaveBeenCalledTimes(1);
    expect(model.dispose).not.toHaveBeenCalled();
  });

  describe("with the model's input width capped", () => {
    const bitmap = { close: vi.fn() };
    const wideVideo = document.createElement("video");
    Object.defineProperties(wideVideo, { videoWidth: { value: 1280 }, videoHeight: { value: 720 } });

    beforeEach(() => {
      bitmap.close.mockClear();
      vi.stubGlobal(
        "createImageBitmap",
        vi.fn(async () => bitmap),
      );
    });

    const renderWithInputWidth = (video: HTMLVideoElement, visionInputWidth: number) =>
      render(
        <MemoryRouter>
          <AppConfigProvider visionInputWidth={visionInputWidth}>
            <CharacterCanvas video={video} mediaStream={mediaStream} onPlayersChange={vi.fn()} />
          </AppConfigProvider>
        </MemoryRouter>,
      );

    it("gives the model a copy scaled to that width, keeping the video's shape, and closes it", async () => {
      renderWithInputWidth(wideVideo, 640);
      await waitFor(() => expect(model.detect).toHaveBeenCalled());

      expect(createImageBitmap).toHaveBeenCalledWith(
        wideVideo,
        expect.objectContaining({ resizeWidth: 640, resizeHeight: 360 }),
      );
      expect(model.detect).toHaveBeenCalledWith(bitmap, expect.any(Number), undefined);
      await waitFor(() => expect(bitmap.close).toHaveBeenCalled());
    });

    it("gives the model the video itself when it is no wider than the cap, or the cap is 0", async () => {
      renderWithInputWidth(wideVideo, 0);
      await waitFor(() => expect(model.detect).toHaveBeenCalledWith(wideVideo, expect.any(Number), undefined));
      expect(createImageBitmap).not.toHaveBeenCalled();
    });

    it("tells the model the part of the frame an enlarged floor shows, so it can drop hands at its edge", async () => {
      render(
        <MemoryRouter>
          <AppConfigProvider visionInputWidth={0}>
            <CharacterCanvas
              video={wideVideo}
              mediaStream={mediaStream}
              onPlayersChange={vi.fn()}
              crop={{ width: 2, height: 1, left: -0.5, top: 0 }}
            />
          </AppConfigProvider>
        </MemoryRouter>,
      );
      const shown = { left: 0.25, top: 0, right: 0.75, bottom: 1 };
      await waitFor(() => expect(model.detect).toHaveBeenCalledWith(wideVideo, expect.any(Number), shown));
    });
  });

  describe("with a model whose frames are finished by hand", () => {
    /** Frames given to the model, each finished by hand. */
    let pending: { finish: () => void; fail: () => void }[];
    let inFlight: number;
    let mostInFlight: number;
    /** What happened, in order: each frame given to the model, and each frame reported. */
    let events: string[];

    beforeEach(() => {
      [pending, inFlight, mostInFlight, events] = [[], 0, 0, []];
      model.detect.mockImplementation(
        (_source: unknown, timestamp: number) =>
          new Promise<VisionFrame>((resolve, reject) => {
            events.push("detect");
            mostInFlight = Math.max(mostInFlight, ++inFlight);
            const settle = (outcome: () => void) => () => {
              inFlight--;
              outcome();
            };
            pending.push({
              finish: settle(() => resolve(fakeFrame(1, timestamp))),
              fail: settle(() => reject(new Error("no frame"))),
            });
          }),
      );
    });

    /** Lets the model finish (or fail) its oldest frame, and the loop act on it. */
    const settleDetection = async (outcome: "finish" | "fail" = "finish") => {
      await waitFor(() => expect(pending.length).toBeGreaterThan(0));
      await act(async () => pending.shift()![outcome]());
    };

    /** A new frame from the camera. */
    const videoFrame = () => act(async () => runNextFrame());

    it("gives the model the next frame before reporting and drawing the one it returned, one frame at a time", async () => {
      renderCanvas({ onPlayersChange: () => void events.push("report") });
      await waitFor(() => expect(pending).toHaveLength(1));

      await videoFrame(); // the camera moves on while the model works
      await settleDetection();
      await videoFrame();
      await settleDetection();

      expect(events.slice(0, 5)).toEqual(["detect", "detect", "report", "detect", "report"]);
      expect(mostInFlight).toBe(1);
    });

    it("waits for a new camera frame, rather than retrying at once, after a frame fails", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => undefined);
      renderCanvas({ onPlayersChange: vi.fn() });

      await settleDetection("fail");
      expect(model.detect).toHaveBeenCalledTimes(1);

      await videoFrame();
      await waitFor(() => expect(model.detect).toHaveBeenCalledTimes(2));
    });

    it("waits for the old loop's frame before a replacing loop gives the model one", async () => {
      const onPlayersChange = vi.fn();
      const { rerender } = renderCanvas({ onPlayersChange, maskType: "binary" });
      await waitFor(() => expect(pending).toHaveLength(1));

      rerender(
        <CharacterCanvas
          video={video}
          mediaStream={mediaStream}
          onPlayersChange={onPlayersChange}
          maskType="colored"
        />,
      );
      await videoFrame();
      expect(model.detect).toHaveBeenCalledTimes(1);

      await settleDetection();
      await waitFor(() => expect(model.detect).toHaveBeenCalledTimes(2));
      expect(mostInFlight).toBe(1);
    });

    it("gives the model no more frames once stopped", async () => {
      const { unmount } = renderCanvas({ onPlayersChange: vi.fn() });
      await waitFor(() => expect(pending).toHaveLength(1));
      await videoFrame();
      await settleDetection();
      await waitFor(() => expect(model.detect).toHaveBeenCalledTimes(2));

      unmount();
      await settleDetection();

      expect(model.detect).toHaveBeenCalledTimes(2);
      expect(queuedFrames.size).toBe(0);
    });
  });
});
