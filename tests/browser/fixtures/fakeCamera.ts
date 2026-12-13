import type { Page } from "@playwright/test";

/** The scenes the fake webcam can show: drawn ones, or a photo the camera was installed with. */
export type FakeCameraImage = "room" | "person" | `photo:${string}`;

/** What the fake webcam exposes to the page, and so to tests. */
export interface FakeCameraState {
  /** Replaces the scene the camera shows; the next captured frames differ. */
  setImage: (image: FakeCameraImage) => void;
  /** Every stream the page has been given, oldest first. */
  streams: MediaStream[];
  /** What each stream was asked for, oldest first. */
  constraints: MediaStreamConstraints[];
  /** Drawn over every frame after the scene, eg. {@link TIME_CODE}'s time code. */
  overlay?: (context: CanvasRenderingContext2D, width: number) => void;
}

/**
 * The time code painted across the top of each frame, so a recording's frames can be timed: `performance.now()` in
 * steps of `stepMs`, wrapping at 2^`bits`, as a row of black (0) and white (1) blocks, most significant first,
 * `height` pixels tall.
 */
export const TIME_CODE = { bits: 16, stepMs: 4, height: 24 };

/** Runs in the page after {@link fakeCameraScript}: paints the time code over every frame. */
function timeCodeScript({ bits, stepMs, height }: typeof TIME_CODE): void {
  window.__fakeCamera.overlay = (context, width) => {
    const code = Math.round(performance.now() / stepMs) % 2 ** bits;
    for (let bit = 0; bit < bits; bit++) {
      context.fillStyle = (code >> (bits - 1 - bit)) & 1 ? "#fff" : "#000";
      context.fillRect((bit * width) / bits, 0, width / bits, height);
    }
  };
}

declare global {
  interface Window {
    __fakeCamera: FakeCameraState;
  }
}

/** What the fake webcam is set up with. */
interface FakeCameraSetup {
  /** Image URLs by name, for `setImage("photo:<name>")`. */
  photoUrls: Record<string, string>;
  /** The camera's width, in pixels. */
  width: number;
  /** The camera's height, in pixels. */
  height: number;
  /** The cameras the browser lists. */
  cameras: Pick<MediaDeviceInfo, "kind" | "deviceId" | "label" | "groupId">[];
}

/**
 * Runs in the page before its own scripts: `getUserMedia` returns a stream captured from a canvas, and
 * `window.__fakeCamera` switches the scene and exposes the streams. It must be self-contained, as
 * Playwright sends it to the page as source.
 */
function fakeCameraScript({ photoUrls, width, height, cameras }: FakeCameraSetup): void {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("the fake camera needs a 2D canvas");

  const photos = new Map(Object.entries(photoUrls).map(([name, src]) => [name, Object.assign(new Image(), { src })]));

  /** Paints a photo, scaled to fit, on black; it paints once the photo has loaded. */
  const paintPhoto = (photo: HTMLImageElement | undefined) => {
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    if (!photo?.complete || photo.naturalWidth === 0) return;
    const scale = Math.min(width / photo.naturalWidth, height / photo.naturalHeight);
    const [w, h] = [photo.naturalWidth * scale, photo.naturalHeight * scale];
    context.drawImage(photo, (width - w) / 2, (height - h) / 2, w, h);
  };

  /** Paints a photo, or a plain room, optionally with a simple person standing in it. */
  const paint = (image: FakeCameraImage) => {
    if (image.startsWith("photo:")) return paintPhoto(photos.get(image.slice("photo:".length)));
    context.fillStyle = "#d9d4c7";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#b9b09a";
    context.fillRect(0, height * 0.7, width, height * 0.3);
    context.fillStyle = "#8fa3ad";
    context.fillRect(width * 0.08, height * 0.12, width * 0.2, height * 0.24);

    if (image !== "person") return;
    context.fillStyle = "#2f4858";
    context.beginPath();
    context.arc(width / 2, height * 0.2, width * 0.08, 0, Math.PI * 2);
    context.fill();
    context.fillRect(width * 0.43, height * 0.28, width * 0.14, height * 0.32);
    context.fillRect(width * 0.3, height * 0.32, width * 0.11, height * 0.22);
    context.fillRect(width * 0.59, height * 0.32, width * 0.11, height * 0.22);
    context.fillRect(width * 0.44, height * 0.6, width * 0.05, height * 0.35);
    context.fillRect(width * 0.51, height * 0.6, width * 0.05, height * 0.35);
  };

  const streams: MediaStream[] = [];
  let image: FakeCameraImage = "room";
  const state: FakeCameraState = { streams, constraints: [], setImage: () => undefined };
  state.setImage = (next) => {
    image = next;
    paint(image);
  };
  window.__fakeCamera = state;
  paint(image);
  // A canvas only sends frames when it is painted, so repaint at a webcam's rate to keep frames coming
  setInterval(() => (paint(image), state.overlay?.(context, width)), 1000 / 30);

  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: {
      getUserMedia: async (constraints: MediaStreamConstraints) => {
        const stream = canvas.captureStream(30);
        streams.push(stream);
        state.constraints.push(constraints);
        return stream;
      },
      // Sharing the screen, which headless Chromium can't, shares the fake camera's picture: enough to record
      getDisplayMedia: async () => canvas.captureStream(30),
      enumerateDevices: async () => cameras,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    },
  });
}

/** Two cameras to choose from, as a laptop with a camera plugged in has. */
const FAKE_CAMERAS: FakeCameraSetup["cameras"] = [
  { kind: "videoinput", deviceId: "fake-laptop", label: "Fake laptop camera", groupId: "fake" },
  { kind: "videoinput", deviceId: "fake-rear", label: "Fake rear camera", groupId: "fake" },
];

/**
 * Installs a fake webcam before the page's own scripts run, so the real camera pipeline runs without a
 * physical camera.
 * @param photos image URLs by name, shown by `setImage("photo:<name>")`, letterboxed to the camera's shape
 * @param size the camera's resolution; 640×480 unless given
 * @param timeCode whether each frame shows when it was painted; see {@link TIME_CODE}
 */
/**
 * Runs in the page after {@link fakeCameraScript}: a canvas track names no device, but a webcam's names the one asked
 * for, or the default (listed first), so each fake track is given that device's id.
 */
function nameFakeDevicesScript(defaultDeviceId: string) {
  const { mediaDevices } = navigator;
  const open = mediaDevices.getUserMedia.bind(mediaDevices);
  mediaDevices.getUserMedia = async (constraints?: MediaStreamConstraints) => {
    const stream = await open(constraints);
    const video = constraints?.video;
    const asked = typeof video === "object" && typeof video.deviceId === "object" ? video.deviceId : undefined;
    const deviceId = String((asked && "exact" in asked ? asked.exact : undefined) ?? defaultDeviceId);
    for (const track of stream.getVideoTracks()) {
      const settings = track.getSettings.bind(track);
      track.getSettings = () => ({ ...settings(), deviceId });
    }
    return stream;
  };
}

export const installFakeCamera = async (
  page: Page,
  photos: Record<string, string> = {},
  size = { width: 640, height: 480 },
  timeCode = false,
): Promise<void> => {
  await page.addInitScript(fakeCameraScript, { photoUrls: photos, ...size, cameras: FAKE_CAMERAS });
  await page.addInitScript(nameFakeDevicesScript, FAKE_CAMERAS[0].deviceId);
  if (timeCode) await page.addInitScript(timeCodeScript, TIME_CODE);
};
