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
