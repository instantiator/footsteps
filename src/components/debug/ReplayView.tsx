import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
  type SyntheticEvent,
} from "react";
import { drawFrame, frameAt, scenesAt, type UnzippedRecording } from "../../debug/Replay";
import { describeRule, rulesAt } from "../../debug/ReplayTimeline";
import ReplayTimeline from "./ReplayTimeline";
import type { RecordedFrameEntry } from "../../debug/RecordingFormat";

/** A video (or picture) file from the recording, as a URL to show, released when the view goes. */
const useVideoUrl = (files: UnzippedRecording["files"], path: string | undefined, type: string) => {
  const url = useMemo(
    () => (path && files[path] ? URL.createObjectURL(new Blob([files[path].slice()], { type })) : undefined),
    [files, path, type],
  );
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  return url;
};

/**
 * A `MediaRecorder` video has no length in its header, so the browser can't seek it or show its length: seeking past
 * the end makes it find out, then it goes back to the start.
 */
const findLength = (video: HTMLVideoElement) => {
  if (video.duration !== Infinity) return;
  video.addEventListener("durationchange", () => (video.currentTime = 0), { once: true });
  video.currentTime = Number.MAX_SAFE_INTEGER;
};

/** Draws the recorded frame for each video frame shown, playing or stepped to, and gives the frame shown. */
const useOverlay = (
  video: RefObject<HTMLVideoElement | null>,
  canvas: RefObject<HTMLCanvasElement | null>,
  { recording, files }: UnzippedRecording,
) => {
  const [frame, setFrame] = useState<RecordedFrameEntry>();
  const show = useCallback(
    (seconds: number) => {
      const shown = frameAt(recording, seconds * 1000);
      const ctx = canvas.current?.getContext("2d");
      if (ctx) {
        if (shown) drawFrame(ctx, shown, files);
        else ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      }
      setFrame(shown);
    },
    [recording, files, canvas],
  );
  useEffect(() => {
    const player = video.current;
    if (!player) return;
    let request = 0;
    // Paused, a seek shows its frame: the video frame drawn for it can be just before, and would show the one before
    const each: VideoFrameRequestCallback = (_, { mediaTime }) => {
      if (!player.paused) show(mediaTime);
      request = player.requestVideoFrameCallback(each);
    };
    request = player.requestVideoFrameCallback(each);
    const seeked = () => show(player.currentTime);
    player.addEventListener("seeked", seeked);
    return () => {
      player.cancelVideoFrameCallback(request);
      player.removeEventListener("seeked", seeked);
    };
  }, [video, show]);
  return frame;
};

/** Keeps the screen's video playing, paused and seeked in step with the camera's. */
const useInStep = (camera: RefObject<HTMLVideoElement | null>, screen: RefObject<HTMLVideoElement | null>) => {
  useEffect(() => {
    const [leader, follower] = [camera.current, screen.current];
    if (!leader || !follower) return;
    const play = () => void follower.play();
    const pause = () => follower.pause();
    const align = () => {
      if (Math.abs(follower.currentTime - leader.currentTime) > 0.1) follower.currentTime = leader.currentTime;
    };
    const events: [string, () => void][] = [
      ["play", play],
      ["pause", pause],
      ["seeked", align],
      ["timeupdate", align],
    ];
    events.forEach(([name, handler]) => leader.addEventListener(name, handler));
    return () => events.forEach(([name, handler]) => leader.removeEventListener(name, handler));
  }, [camera, screen]);
};

/** A video's shape, width over height, until it has loaded: a webcam's 16:9. */
const LOADING_ASPECT = 16 / 9;

/** Props for {@link VideoPanel}. */
interface VideoPanelProps {
  /** What the video shows. */
  title: string;
  /** The recorded frame shown, as "X / Y". */
  frame: string;
  /** The video's width over its height. */
  aspect: number;
  children: ReactNode;
}

/**
 * A titled panel for a video, whose width shares the row with its neighbour in proportion to its video's shape, so
 * videos side by side are the same height and fill the row.
 */
function VideoPanel({ title, frame, aspect, children }: VideoPanelProps) {
  return (
    <figure style={{ flex: `${aspect} 1 0`, minWidth: 0, margin: 0 }}>
      <figcaption>
        <strong>{title},</strong> frame {frame}
      </figcaption>
      <div style={{ position: "relative" }}>{children}</div>
    </figure>
  );
}

/** Each video's shape, by name, learnt as each loads, which also finds its length (see {@link findLength}). */
const useAspects = () => {
  const [aspects, setAspects] = useState<Record<string, number>>({});
  const loaded = (name: string) => (event: SyntheticEvent<HTMLVideoElement>) => {
    const video = event.currentTarget;
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      setAspects((known) => ({ ...known, [name]: video.videoWidth / video.videoHeight }));
    }
    findLength(video);
  };
  return { aspectOf: (name: string) => aspects[name] ?? LOADING_ASPECT, loaded };
};

/**
 * The recording's length in milliseconds: the camera video's once the browser knows it, and until then the last
 * frame's time.
 */
const useDuration = (recording: UnzippedRecording["recording"]) => {
  const [videoMs, setVideoMs] = useState<number>();
  const changed = (event: SyntheticEvent<HTMLVideoElement>) => {
    const { duration } = event.currentTarget;
    if (Number.isFinite(duration) && duration > 0) setVideoMs(duration * 1000);
  };
  return { durationMs: videoMs ?? Math.max(recording.frames.at(-1)?.videoMs ?? 0, 1), changed };
};

/** The rules the game fired since the frame before the one shown, if any. */
function RulesFired({ recording, frame }: { recording: UnzippedRecording["recording"]; frame: RecordedFrameEntry }) {
  const rules = rulesAt(recording.rules, recording.frames, frame);
  if (rules.length === 0) return null;
  return (
    <>
      <p>Rules fired since the frame before:</p>
      <ul id="replay-frame-rules">
        {rules.map((rule, index) => (
          <li key={index}>{describeRule(rule)}</li>
        ))}
      </ul>
    </>
  );
}

/** The picture the model was given for the frame shown, if the recording kept it (`recordingModelFrames`). */
function ModelInput({ files, path }: { files: UnzippedRecording["files"]; path: string | undefined }) {
  const url = useVideoUrl(files, path, "image/jpeg");
  if (!url) return null;
  return (
    <figure style={{ margin: 0 }}>
      <img id="replay-input" src={url} alt="What the model was given" style={{ maxWidth: "100%" }} />
      <figcaption>The picture the model was given</figcaption>
    </figure>
  );
}

/** The recorded frame shown: when it was, the scenes, and each person the game tracked. */
function FrameDetails({ recording, frame }: { recording: UnzippedRecording["recording"]; frame?: RecordedFrameEntry }) {
  if (!frame) return <p id="replay-frame">Before the first frame the game processed.</p>;
  const scenes = scenesAt(recording, frame.videoMs);
  return (
    <div id="replay-frame">
      <p>
        Frame {frame.index + 1} of {recording.frames.length}, at {(frame.videoMs / 1000).toFixed(2)} s; the model took{" "}
        {Math.round(frame.inferenceMs)} ms and found {frame.detected.length}.
      </p>
      {scenes && <p>Scenes: {scenes.scenes}</p>}
      <RulesFired recording={recording} frame={frame} />
      <ul>
        {frame.players.map(({ id, number, role, position, offBy }) => (
          <li key={id}>
            Player {number ?? "?"} (id {id}): {role}, {frame.states[id] ?? "state not recorded"}
            {position && `, at (${Math.round(position.x)}, ${Math.round(position.y)})`}
            {offBy > 0 && `, ${offBy.toFixed(1)} off the floor`}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Replays a debug recording: the camera's video with what the game saw drawn over it, frame by frame, and the game's
 * screen beside it when that was recorded.
 */
export default function ReplayView({ unzipped }: { unzipped: UnzippedRecording }) {
  const { recording, files } = unzipped;
  const camera = useRef<HTMLVideoElement>(null);
  const screen = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cameraUrl = useVideoUrl(files, recording.video, recording.videoType);
  const screenUrl = useVideoUrl(files, recording.screen, recording.videoType);
  const frame = useOverlay(camera, canvas, unzipped);
  const { aspectOf, loaded } = useAspects();
  const { durationMs, changed } = useDuration(recording);
  useInStep(camera, screen);
  const seek = (ms: number) => {
    if (camera.current) camera.current.currentTime = ms / 1000 + 0.001;
  };
  /** Shows the recorded frame before or after the video's, which a step's seek sets at once, before it is drawn. */
  const step = (by: number) => {
    const current = camera.current && frameAt(recording, camera.current.currentTime * 1000);
    const next = recording.frames[(current ? current.index : -1) + by];
    if (next) seek(next.videoMs);
  };
  const shown = `${frame ? frame.index + 1 : 0} / ${recording.frames.length}`;

  return (
    <div>
      <div style={{ display: "flex", gap: "1rem", alignItems: "flex-start" }}>
        <VideoPanel title="Camera view" frame={shown} aspect={aspectOf("camera")}>
          <video
            ref={camera}
            src={cameraUrl}
            controls
            muted
            style={{ display: "block", width: "100%" }}
            onLoadedMetadata={loaded("camera")}
            onDurationChange={changed}
          />
          <canvas
            ref={canvas}
            id="replay-overlay"
            style={{ position: "absolute", inset: 0, width: "100%", pointerEvents: "none", opacity: 0.7 }}
          />
        </VideoPanel>
        {screenUrl && (
          <VideoPanel title="Scene view" frame={shown} aspect={aspectOf("screen")}>
            <video
              ref={screen}
              src={screenUrl}
              muted
              style={{ display: "block", width: "100%" }}
              onLoadedMetadata={loaded("screen")}
            />
          </VideoPanel>
        )}
      </div>
      <ReplayTimeline recording={recording} frame={frame} durationMs={durationMs} onSeek={seek} onStep={step} />
      <FrameDetails recording={recording} frame={frame} />
      <ModelInput files={files} path={frame?.input} />
    </div>
  );
}
