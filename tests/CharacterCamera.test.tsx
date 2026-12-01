import { render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveCameraChoice } from "../src/components/camera/CameraChoice";
import CharacterCamera from "../src/components/camera/CharacterCamera";
import { FakeMediaStream, FakeMediaStreamTrack, stubMediaPlayback } from "./helpers/media";
import { stubGetUserMedia } from "./helpers/permissions";
import { stubVisibility } from "./helpers/wakeLock";

/** Renders the camera with spied callbacks, given its video back as the layout does. */
const renderCamera = () => {
  const props = {
    setStream: vi.fn(),
    setVideo: vi.fn(),
    onAspectChange: vi.fn(),
    onError: vi.fn(),
  };
  const view = render(<CharacterCamera stream={undefined} video={null} mirror={false} {...props} />);
  const video = view.container.querySelector("video");
  view.rerender(<CharacterCamera stream={undefined} video={video} mirror={false} {...props} />);
  return { ...view, ...props };
};

let camera: ReturnType<typeof stubGetUserMedia>;

beforeEach(() => {
  localStorage.clear();
  stubMediaPlayback();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  camera.restore();
  vi.restoreAllMocks();
});

describe("CharacterCamera", () => {
  describe("a camera that stops", () => {
    /** Renders with a shared stream, as the layout does once the camera has started. */
    const renderWithStream = () => {
      camera = stubGetUserMedia();
      const track = new FakeMediaStreamTrack();
      const setStream = vi.fn();
      const props = { setVideo: vi.fn(), onAspectChange: vi.fn(), onError: vi.fn(), mirror: false };
      render(<CharacterCamera stream={new FakeMediaStream([track])} video={null} setStream={setStream} {...props} />);
      return { track, setStream };
    };

    it("is dropped, to be opened again, as the page shows after the device has slept", () => {
      const visibility = stubVisibility();
      try {
        const { track, setStream } = renderWithStream();
        visibility.set("hidden");
        track.readyState = "ended";
        document.dispatchEvent(new Event("visibilitychange"));
        expect(setStream).not.toHaveBeenCalled();

        visibility.set("visible");
        document.dispatchEvent(new Event("visibilitychange"));
        expect(setStream).toHaveBeenCalledWith(undefined);
      } finally {
        visibility.restore();
      }
    });

    it("is dropped as the browser ends its track, and kept while it is live", () => {
      const { track, setStream } = renderWithStream();
      document.dispatchEvent(new Event("visibilitychange"));
      expect(setStream).not.toHaveBeenCalled();

      track.readyState = "ended";
      track.dispatchEvent(new Event("ended"));
      expect(setStream).toHaveBeenCalledWith(undefined);
    });
  });

  it("shares the stream once the video is playing", async () => {
    camera = stubGetUserMedia();
    const { setStream, onAspectChange, onError } = renderCamera();

    await waitFor(() => expect(setStream).toHaveBeenCalledTimes(1));
    expect(onAspectChange).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it("uses the camera chosen on the landing page", async () => {
    saveCameraChoice({ deviceId: "rear", mirror: false });
    camera = stubGetUserMedia();
    const { setStream } = renderCamera();

    await waitFor(() => expect(setStream).toHaveBeenCalledTimes(1));
    expect(camera.getUserMedia).toHaveBeenCalledOnce();
    expect(camera.getUserMedia.mock.calls[0][0]).toMatchObject({ video: { deviceId: { exact: "rear" } } });
  });

  it("opens the camera at the size chosen on the landing page", async () => {
    saveCameraChoice({ deviceId: "rear", size: { width: 640, height: 480 }, mirror: false });
    camera = stubGetUserMedia();
    const { setStream } = renderCamera();

    await waitFor(() => expect(setStream).toHaveBeenCalledTimes(1));
    expect(camera.getUserMedia.mock.calls[0][0]).toMatchObject({
      video: { width: { ideal: 640 }, height: { ideal: 480 } },
    });
  });

  it("stays on its camera when the cameras change during play", async () => {
    camera = stubGetUserMedia();
    const { setStream } = renderCamera();
    await waitFor(() => expect(setStream).toHaveBeenCalledTimes(1));

    saveCameraChoice({ deviceId: "other", mirror: false });
    camera.changeDevices();
    await Promise.resolve();

    expect(camera.getUserMedia).toHaveBeenCalledOnce();
  });

  it("reports an error, rather than waiting forever, when the camera can't start", async () => {
    camera = stubGetUserMedia(new DOMException("Device in use", "NotReadableError"));
    const { setStream, onError } = renderCamera();

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(setStream).not.toHaveBeenCalled();
  });

  it("turns the camera off when unmounted before the stream arrives", async () => {
    camera = stubGetUserMedia();
    const track = new FakeMediaStreamTrack();
    let resolve: (stream: MediaStream) => void = () => undefined;
    camera.getUserMedia.mockReturnValue(new Promise((done) => (resolve = done)));
    const { unmount, setStream, onError } = renderCamera();

    unmount();
    resolve(new FakeMediaStream([track]));

    await waitFor(() => expect(track.stop).toHaveBeenCalled());
    expect(setStream).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it("turns the camera off when the video can't play", async () => {
    camera = stubGetUserMedia();
    const track = new FakeMediaStreamTrack();
    camera.getUserMedia.mockResolvedValue(new FakeMediaStream([track]));
    vi.spyOn(HTMLMediaElement.prototype, "play").mockRejectedValue(new DOMException("blocked", "NotAllowedError"));
    const { onError } = renderCamera();

    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(track.stop).toHaveBeenCalled();
  });
});
