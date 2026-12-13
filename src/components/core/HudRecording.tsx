import type { CSSProperties } from "react";
import { useRecorder } from "../../debug/RecorderContext";
import { hudControlStyle } from "./HudStyles";

/** A recording's length as minutes and seconds, eg. "0:07". */
const minutesAndSeconds = (ms: number): string => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/** The seconds left before recording starts, large over the scene, so the player can read them from across the room. */
const countdownStyle: CSSProperties = {
  position: "fixed",
  inset: 0,
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: "40vh",
  fontWeight: "bold",
  color: "#e00",
  textShadow: "0 0 2vh #fff",
  pointerEvents: "none",
};

/** What the recorder is doing, in red. */
const statusStyle = { ...hudControlStyle, padding: 0, color: "#e00", fontWeight: "bold" } as const;

/** The recording indicator: centred at the top of the game, on the HUD bars' semi-transparent white. */
const indicatorStyle: CSSProperties = {
  position: "absolute",
  top: 10,
  left: "50%",
  transform: "translateX(-50%)",
  display: "flex",
  alignItems: "center",
  gap: 8,
  padding: "6px 10px",
  background: "#ffffffaa",
  borderRadius: 10,
  color: "#e00",
  fontFamily: "var(--app-font)",
  fontWeight: "bold",
};

/** The red recording dot. */
const dotStyle: CSSProperties = { width: "0.9em", height: "0.9em", borderRadius: "50%", background: "#e00" };

/**
 * While recording, a red dot and "Recording 7s" at the top of the game, with a stop button beside them, so a recording
 * can be seen and stopped without opening the menu.
 */
export function RecordingIndicator() {
  const { recorder, state, elapsedMs } = useRecorder();
  if (!recorder || state !== "recording") return null;
  return (
    <div className="recording-indicator" style={indicatorStyle}>
      <span aria-hidden="true" style={dotStyle} />
      <span>Recording {Math.floor(elapsedMs / 1000)}s</span>
      <button
        style={{ ...hudControlStyle, padding: 4, lineHeight: 0 }}
        aria-label="Stop recording"
        title="Stop recording"
        onClick={() => void recorder.stop()}
      >
        <svg viewBox="0 0 10 10" width="0.9em" height="0.9em" aria-hidden="true">
          <rect width="10" height="10" rx="1" fill="currentColor" />
        </svg>
      </button>
    </div>
  );
}

/** The countdown before recording starts, over the game, so it shows there even while the menu is popped out. */
export function RecordingCountdown() {
  const { state, countdownLeftMs } = useRecorder();
  if (state !== "counting") return null;
  return (
    <output className="recording-countdown" aria-hidden="true" style={countdownStyle}>
      {Math.ceil(countdownLeftMs / 1000)}
    </output>
  );
}

/**
 * Record, then Stop, and Download once a recording is held, with what the recorder is doing: in the menu, under Debug
 * mode while it's on, in a game with a camera.
 */
export function RecordButtons() {
  const { recorder, state, canRecord, elapsedMs, countdownLeftMs } = useRecorder();
  if (!recorder || (!canRecord && state === "idle")) return null;
  const busy = state === "recording" || state === "counting";
  return (
    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, paddingLeft: "1.6em" }}>
      {busy ? (
        <button style={hudControlStyle} onClick={() => void recorder.stop()}>
          Stop
        </button>
      ) : (
        <button style={hudControlStyle} onClick={() => void recorder.record()} disabled={!canRecord}>
          Record
        </button>
      )}
      {state === "held" && (
        <button style={hudControlStyle} onClick={() => void recorder.download()}>
          Download
        </button>
      )}
      {state === "counting" && <output style={statusStyle}>Recording in {Math.ceil(countdownLeftMs / 1000)}…</output>}
      {state === "recording" && <output style={statusStyle}>● Recording {minutesAndSeconds(elapsedMs)}</output>}
    </div>
  );
}
