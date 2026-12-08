import { useEffect, useRef, useState, type RefObject } from "react";
import useAppConfig from "../../../providers/AppConfigHook";
import {
  floorToViewport,
  sceneBoxOf,
  viewportPointForImage,
  WHOLE_SCREEN,
  type FloorView,
} from "../../camera/FloorGeometry";
import { QrScanner } from "../../../vision/qr/QrScanner";
import { QrTracker, type TrackedQr } from "../../../vision/qr/QrTracker";
import type { QrCorners } from "../../../vision/qr/QrWorkerProtocol";
import type { Point } from "../../../vision/VisionTypes";

/** A code the camera can see, with its corners in % of the scene box. */
export interface SceneQr {
  /** Stays the same while the code is followed. */
  id: number;
  /** The code's text. */
  text: string;
  /** Its corners in its own orientation: top left, top right, bottom right, bottom left. */
  corners: QrCorners;
}

/** How the camera picture is placed: a 2.5D scene's floor view, or none in a 2D scene, where it fills the viewport. */
interface Placing {
  floor: FloorView | undefined;
  mirrored: boolean;
}

/** Where a point in the camera's picture (as fractions of it) shows in the scene, in % of the scene box. */
export const scenePointForImage = (point: Point, { floor, mirrored }: Placing): Point => {
  const crop = floor?.crop ?? { width: 1, height: 1, left: 0, top: 0 };
  const box = floor ? sceneBoxOf(floor) : WHOLE_SCREEN;
  const at = viewportPointForImage(point, crop, mirrored);
  return {
    x: (100 * (at.x - box.left)) / (box.right - box.left),
    y: (100 * (at.y - box.top)) / (box.bottom - box.top),
  };
};

/**
 * Where a player's published position shows in the scene, in % of the scene box: a 2D scene's positions already are,
 * and a 2.5D scene's are on the floor.
 */
export const scenePointForPosition = (position: Point, floor: FloorView | undefined): Point => {
  if (!floor) return position;
  const at = floorToViewport(floor, position);
  const box = sceneBoxOf(floor);
  return {
    x: (100 * (at.x - box.left)) / (box.right - box.left),
    y: (100 * (at.y - box.top)) / (box.bottom - box.top),
  };
};

/** A tracked code placed in the scene. */
const inScene = ({ id, text, corners }: TrackedQr, size: { width: number; height: number }, placing: Placing) => {
  const [a, b, c, d] = corners.map(({ x, y }) =>
    scenePointForImage({ x: x / size.width, y: y / size.height }, placing),
  );
  return { id, text, corners: [a, b, c, d] satisfies QrCorners };
};

/** What {@link useQrScanning} reads with. */
interface QrScanningOptions extends Placing {
  /** Whether to read codes. */
  scanning: boolean;
  /** Whether the camera is in use: codes are only read from it while it is. */
  camera: boolean;
  /** Codes typed in rather than held up, already in % of the scene box; given with the camera's, or alone without it. */
  simulated: SceneQr[];
  /** How long a code may go unseen before it is gone, in milliseconds. */
  holdMs: number;
  /** Given the codes after each scan, oldest first; given none as scanning stops. */
  onCodes: (codes: SceneQr[], now: number) => void;
}

/**
 * Reads QR codes in the camera's video while `scanning`, at most `qrScansPerSecond` a second, off the main thread,
 * adding the `simulated` codes; without the camera, only the simulated codes are given, as they change.
 * @returns the codes read last, for drawing every animation frame between scans
 */
export function useQrScanning(video: HTMLVideoElement | null, options: QrScanningOptions): RefObject<SceneQr[]> {
  const { qrScansPerSecond, qrReader } = useAppConfig();
  const codesRef = useRef<SceneQr[]>([]);
  const optionsRef = useRef(options);
  useEffect(() => {
    optionsRef.current = options;
  });
  const { holdMs, simulated } = options;
  const scanning = options.scanning && options.camera;
  const simulating = options.scanning && !options.camera;

  useEffect(() => {
    if (!simulating) return;
    codesRef.current = simulated;
    optionsRef.current.onCodes(simulated, performance.now());
  }, [simulating, simulated]);
  useEffect(() => {
    if (!simulating) return;
    return () => {
      codesRef.current = [];
      optionsRef.current.onCodes([], performance.now());
    };
  }, [simulating]);

  useEffect(() => {
    if (!scanning || !video) return;
    const scanner = new QrScanner(qrScansPerSecond, qrReader);
    const tracker = new QrTracker(holdMs);
    let [frame, warned, told] = [0, false, false];
    const tick = () => {
      frame = requestAnimationFrame(tick);
      if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) return;
      const now = performance.now();
      scanner
        .scan(video, now)
        .then((scan) => {
          if (!scan || frame === 0) return;
          if (!told)
            console.info(`QR codes are read with ${scan.reader === "native" ? "the browser's reader" : "zxing"}`);
          told = true;
          const placing = optionsRef.current;
          const read = tracker.update(scan.codes, now).map((code) => inScene(code, scan, placing));
          codesRef.current = [...read, ...placing.simulated];
          placing.onCodes(codesRef.current, now);
        })
        .catch((error: unknown) => {
          if (!warned && frame !== 0) console.warn("Skipped a camera frame whose QR codes could not be read:", error);
          warned = true;
        });
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      frame = 0;
      scanner.dispose();
      codesRef.current = [];
      optionsRef.current.onCodes([], performance.now());
    };
  }, [scanning, video, holdMs, qrScansPerSecond, qrReader]);

  return codesRef;
}

/** The codes typed in, and where a typed code goes. */
interface TypedCodes {
  /** The codes typed in, in % of the scene box. */
  simulated: SceneQr[];
  /** Replaces the codes typed in. */
  onSimulated: (codes: SceneQr[]) => void;
  /** Player 1's place in % of the scene box, in a camera scene; undefined where the pointer is the player. */
  playerAt: (() => Point | undefined) | undefined;
}

/**
 * The codes typed in (Q) while a scene reads codes, cleared as it stops; and where player 1 is in the scene box, in
 * a camera scene, for a typed code to go to (elsewhere the pointer is the player).
 */
export function useTypedCodes(
  { scanning, playerAt }: { scanning: boolean; playerAt?: () => Point | undefined },
  camera: boolean,
  floor: FloorView | undefined,
): TypedCodes {
  const [simulated, onSimulated] = useState<SceneQr[]>([]);
  if (!scanning && simulated.length > 0) onSimulated([]);
  const playerInScene =
    camera && playerAt
      ? () => {
          const position = playerAt();
          return position && scenePointForPosition(position, floor);
        }
      : undefined;
  return { simulated, onSimulated, playerAt: playerInScene };
}
