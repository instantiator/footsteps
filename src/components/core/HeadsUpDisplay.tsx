import { useState } from "react";
import { useNavigate } from "react-router";
import { useRecorder } from "../../debug/RecorderContext";
import { useGameData } from "../../providers/GameDataHook";
import { useGameState } from "../../providers/GameStateHook";
import useFullscreen from "./FullscreenHook";
import HudMenu, { type KeywordEntry } from "./HudMenu";
import { confirmed, hudControlStyle } from "./HudStyles";
import { closeStep } from "./logic/HudNavigation";

/** Where the browser has no fullscreen, what the button does instead, and how to get the real thing. */
const FILL_VIEWPORT_HINT =
  "This browser can't go full screen, so the game fills the window instead. To play without the browser's bars, add this page to your Home Screen and open it from there.";

/** Props for {@link HeadsUpDisplay}. */
interface HeadsUpDisplayProps {
  /** Whether the debug aids are showing. */
  debug: boolean;
  /** Switches the debug aids on or off; no checkbox without it. */
  onToggleDebug?: () => void;
  /** Takes a keyword typed in the menu; no keyword entry without it. */
  onKeyword?: (keyword: string) => void;
}

/** The keyword as it is typed: dark letters with a light glow, centred near the top, over the game. */
const typingStyle = {
  position: "fixed",
  top: "12vh",
  left: 0,
  right: 0,
  textAlign: "center",
  fontSize: "10vh",
  fontWeight: "bold",
  fontFamily: "var(--app-font)",
  color: "#111",
  textShadow: "0 0 0.15em #fff, 0 0 0.3em #fff, 0 0 0.5em #fff",
  pointerEvents: "none",
  zIndex: 1,
} as const;

/** The keyword entry's state, which outlives the menu so the typing can show while the menu is closed or popped out. */
function useKeywordEntry(onKeyword: HeadsUpDisplayProps["onKeyword"]): KeywordEntry | undefined {
  const [text, setText] = useState("");
  const [showTyping, setShowTyping] = useState(true);
  if (!onKeyword) return undefined;
  const submit = () => {
    if (text.trim() !== "") onKeyword(text.trim());
    setText("");
  };
  return { text, setText, showTyping, setShowTyping, submit };
}

/** A bar of icon buttons in a corner, on a semi-transparent white background. */
const barStyle = {
  position: "absolute",
  top: 10,
  display: "flex",
  alignItems: "center",
  gap: 6,
  padding: 6,
  background: "#ffffffaa",
  borderRadius: 10,
} as const;

/** An icon button: a glyph, large enough to hit from a step back. */
const iconStyle = { ...hudControlStyle, fontSize: "1.6em", width: "1.8em", height: "1.8em", padding: 0 } as const;

/** The menu's panels, hung below the burger bar on a semi-transparent white background. */
const menuStyle = {
  position: "absolute",
  top: "calc(100% + 8px)",
  left: 0,
  width: "20em",
  maxHeight: "80vh",
  overflowY: "auto",
  display: "flex",
  flexDirection: "column",
  gap: 8,
  padding: 10,
  background: "#ffffffcc",
  borderRadius: 12,
  color: "#111",
} as const;

/** A recording's length as minutes and seconds, eg. "0:07". */
const minutesAndSeconds = (ms: number): string => {
  const seconds = Math.floor(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
};

/** The seconds left before recording starts, large over the scene, so the player can read them from across the room. */
const countdownStyle: React.CSSProperties = {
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

/**
 * Record, then a countdown, then Stop, and Download once a recording is held: shown while debugging a game with a
 * camera. A red indicator shows while the camera is being recorded.
 */
function RecordButtons() {
  const { recorder, state, canRecord, elapsedMs, countdownLeftMs } = useRecorder();
  if (!recorder || (!canRecord && state === "idle")) return null;
  const secondsLeft = Math.ceil(countdownLeftMs / 1000);
  return (
    <>
      {state === "counting" && (
        <>
          <output style={{ ...hudControlStyle, color: "#e00", fontWeight: "bold" }}>Recording in {secondsLeft}…</output>
          <output className="recording-countdown" aria-hidden="true" style={countdownStyle}>
            {secondsLeft}
          </output>
        </>
      )}
      {state === "recording" || state === "counting" ? (
        <>
          {state === "recording" && (
            <output style={{ ...hudControlStyle, color: "#e00", fontWeight: "bold" }}>
              ● Recording {minutesAndSeconds(elapsedMs)}
            </output>
          )}
          <button style={hudControlStyle} onClick={() => void recorder.stop()}>
            Stop
          </button>
        </>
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
    </>
  );
}

/**
 * The HUD: the menu toggle top left, opening the menu below it; and top right, recording while debugging, the
 * fullscreen toggle, and Close, which steps back from the challenge, stage or game showing after asking.
 */
export default function HeadsUpDisplay(props: HeadsUpDisplayProps) {
  const { isFullscreen, toggle: toggleFullscreen, isFallback } = useFullscreen();
  const { gameState, setGameState } = useGameState();
  const { gameId } = useGameData();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const keyword = useKeywordEntry(props.onKeyword);
  const close = () => {
    const { question, next } = closeStep(gameState);
    if (!confirmed(question)) return;
    if (next) setGameState(next);
    else navigate(`/game/${gameId}`);
  };
  return (
    <>
      {keyword?.showTyping && keyword.text !== "" && (
        <output className="hud-typing" style={typingStyle}>
          {keyword.text}
        </output>
      )}
      <div id="hud-left" style={{ ...barStyle, left: 10 }}>
        <button
          style={iconStyle}
          aria-label="Menu"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="hud-menu"
        >
          ☰
        </button>
        {menuOpen && (
          <div id="hud-menu" style={menuStyle}>
            <HudMenu {...props} keyword={keyword} onDone={() => setMenuOpen(false)} />
          </div>
        )}
      </div>
      <div id="hud-right" style={{ ...barStyle, right: 10 }}>
        {props.debug && <RecordButtons />}
        <button
          style={iconStyle}
          aria-label={isFullscreen ? "Exit full screen" : "Full screen"}
          onClick={toggleFullscreen}
          aria-pressed={isFullscreen}
          title={isFallback ? FILL_VIEWPORT_HINT : undefined}
        >
          ⛶
        </button>
        <button style={iconStyle} aria-label="Close" onClick={close}>
          ✕
        </button>
      </div>
    </>
  );
}
