import { useEffect, useRef, type Dispatch, type RefObject, type SetStateAction } from "react";
import useAppConfig from "../../providers/AppConfigHook";
import { isDefined } from "../../util/ObjectUtils";
import { loadCameraChoice } from "./CameraChoice";
import { getCameraStream, stopTracks } from "./CameraSupport";

/** Props for {@link CharacterCamera}. State is held by the parent, so sibling components can share the video and stream. */
interface CharacterCameraProps {
  /** The webcam stream, once the player has granted access. */
  stream: MediaStream | undefined;
  setStream: Dispatch<SetStateAction<MediaStream | undefined>>;
  /** The preview's video element, once rendered. */
  video: HTMLVideoElement | null;
  setVideo: Dispatch<SetStateAction<HTMLVideoElement | null>>;
  /** Reports the video's aspect ratio (width / height) once it is playing. */
  onAspectChange: Dispatch<SetStateAction<number | undefined>>;
  /** Called when the camera can't start (refused, missing or busy). Keep it stable: a new one restarts the camera. */
  onError: () => void;
  /** Whether to flip the preview like a mirror. */
  mirror: boolean;
}

/** Starts the camera once the video element exists: shares the stream once it is playing, and reports a failure. */
function useCameraStart(
  videoRef: RefObject<HTMLVideoElement | null>,
  {
    video,
    stream,
    setStream,
    setAspect,
    onError,
  }: Pick<CharacterCameraProps, "video" | "stream" | "setStream" | "onError"> & {
    setAspect: CharacterCameraProps["onAspectChange"];
  },
) {
  const { cameraWidth: width, cameraHeight: height } = useAppConfig();
  // An abandoned start turns the camera straight off again
  useEffect(() => {
    const element = videoRef.current;
    if (!video || !element || stream) return;
    let cancelled = false;
    let opened: MediaStream | undefined;
    const start = async () => {
      // The choice is read only here: changing camera means going back to the landing page
      const choice = loadCameraChoice();
      opened = await getCameraStream(choice.size ?? { width, height }, choice.deviceId);
      if (cancelled) return stopTracks(opened);
      element.srcObject = opened;
      await element.play();
      if (cancelled) return stopTracks(opened);
      setStream(opened);
      setAspect(element.videoWidth / element.videoHeight);
    };
    start().catch((error: unknown) => {
      if (isDefined(opened)) stopTracks(opened);
      if (cancelled) return;
      // A browser that offers no camera has nothing to report: the error view says so
      if (!(error instanceof DOMException && error.name === "NotSupportedError"))
        console.warn("The camera could not start:", error);
      onError();
    });
    return () => {
      cancelled = true;
    };
  }, [videoRef, video, stream, setStream, setAspect, onError, width, height]);

  // The shared stream's tracks stop when it is replaced or the camera unmounts
  useEffect(() => () => stream && stopTracks(stream), [stream]);

  useReopenWhenEnded(stream, setStream);
}

/**
 * Drops a stream whose camera has stopped, so it starts again: as the page shows after the device has slept, or as the
 * browser ends the track (eg. the camera was unplugged, or the system took it back).
 */
function useReopenWhenEnded(stream: MediaStream | undefined, setStream: CharacterCameraProps["setStream"]): void {
  useEffect(() => {
    if (!stream) return;
    const tracks = stream.getVideoTracks();
    const reopenIfEnded = () => {
      if (document.visibilityState !== "visible") return;
      if (tracks.some((track) => track.readyState === "ended")) setStream(undefined);
    };
    document.addEventListener("visibilitychange", reopenIfEnded);
    tracks.forEach((track) => track.addEventListener("ended", reopenIfEnded));
    return () => {
      document.removeEventListener("visibilitychange", reopenIfEnded);
      tracks.forEach((track) => track.removeEventListener("ended", reopenIfEnded));
    };
  }, [stream, setStream]);
}

/** Captures the player's webcam into a small preview video, for the segmentation to read. */
export default function CharacterCamera({
  stream,
  setStream,
  video,
  setVideo,
  onAspectChange: setAspect,
  onError,
  mirror,
}: CharacterCameraProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    setVideo(videoRef.current);
  }, [setVideo, videoRef]);

  useCameraStart(videoRef, { video, stream, setStream, setAspect, onError });

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "start" }}>
      {/* oxlint-disable-next-line jsx-a11y/media-has-caption -- a live, silent preview of the player: nothing to caption */}
      <video
        ref={videoRef}
        style={{
          width: "12vw",
          height: "auto",
          transform: mirror ? "scaleX(-1)" : undefined,
          border: "solid 2px grey",
        }}
        autoPlay
        playsInline
      />
    </div>
  );
}
