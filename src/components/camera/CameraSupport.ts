import { isDefined } from "../../util/ObjectUtils";
import type { Point, VisionPerson } from "../../vision/VisionTypes";

/** Whether an error means the camera asked for isn't there (eg. unplugged), rather than that it was refused or busy. */
const isMissingCamera = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "name" in error &&
  (error.name === "OverconstrainedError" || error.name === "NotFoundError");

/**
 * Whether the browser offers the camera at all: it doesn't off a secure origin (eg. http on a LAN address), or
 * outside a browser.
 */
export const hasCameraApi = (): boolean => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

/**
 * Asks the player for their webcam; rejects if it is refused or unavailable, and with a `NotSupportedError` when the
 * browser offers no camera. Callers report the failure where they handle it, with `warnCameraFailed`.
 * @param size the resolution to ask for, which the camera may not give; the camera's default if omitted
 * @param deviceId the camera to use, falling back to the system default if it has gone; the system default if omitted
 */
export const getCameraStream = async (size?: { width: number; height: number }, deviceId?: string) => {
  if (!hasCameraApi()) throw new DOMException("This browser offers no camera here", "NotSupportedError");
  const sized = size ? { width: { ideal: size.width }, height: { ideal: size.height } } : {};
  const defaultCamera = () => navigator.mediaDevices.getUserMedia({ video: size ? sized : true });
  if (deviceId === undefined) return await defaultCamera();
  try {
    return await navigator.mediaDevices.getUserMedia({ video: { ...sized, deviceId: { exact: deviceId } } });
  } catch (err) {
    if (!isMissingCamera(err)) throw err;
    return await defaultCamera();
  }
};

/**
 * Warns that the camera couldn't start, naming the error, so a camera that is busy, missing or refused shows in the
 * console. A browser that offers no camera has nothing to report: the page says so.
 */
export const warnCameraFailed = (error: unknown): void => {
  if (!(error instanceof DOMException && error.name === "NotSupportedError"))
    console.warn("The camera could not start:", error);
};

/** The cameras the browser lists, which it only names once the camera permission is granted; none if it can't list. */
export const listCameras = async (): Promise<MediaDeviceInfo[]> =>
  typeof navigator === "undefined" || !navigator.mediaDevices?.enumerateDevices
    ? []
    : (await navigator.mediaDevices.enumerateDevices()).filter(({ kind }) => kind === "videoinput");

/** Stops every track in a stream, which turns the camera off. */
export const stopTracks = (stream: MediaStream) => stream.getTracks().forEach((track) => track.stop());

/** A person's feet position, both in pixels and as a percentage of the frame. */
export interface FootPosition {
  /** Position in pixels of the mask. */
  absolute: {
    /** Pixels from the left. */
    x: number;
    /** Pixels from the top. */
    y: number;
  };
  /** Position as a percentage of the frame, for placing over a differently sized layer. */
  percent: {
    /** Percentage of the width, from the left. */
    x: number;
    /** Percentage of the height, from the top. */
    y: number;
  };
}

/**
 * Where a person's feet are: midway between the feet the model placed, at the lower foot's height.
 * @param offScreenThreshold_percent feet lower than this (% of height) count as off screen
 * @returns the feet position, or null if neither foot was placed or they are off screen
 */
export function feetOf(
  { keyPoints }: Pick<VisionPerson, "keyPoints">,
  width: number,
  height: number,
  offScreenThreshold_percent?: number,
): FootPosition | null {
  const feet = [keyPoints.leftFoot, keyPoints.rightFoot].filter((foot): foot is Point => foot !== null);
  if (feet.length === 0 || width <= 0 || height <= 0) return null;

  const x = feet.reduce((total, foot) => total + foot.x, 0) / feet.length;
  const y = Math.max(...feet.map((foot) => foot.y));
  const percent = { x: (100 * x) / width, y: (100 * y) / height };
  if (isDefined(offScreenThreshold_percent) && percent.y > offScreenThreshold_percent) return null;
  return { absolute: { x, y }, percent };
}
