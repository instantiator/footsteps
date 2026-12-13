import { useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { useRecorder } from "../../debug/RecorderContext";
import { useGameData } from "../../providers/GameDataHook";
import { useGameState } from "../../providers/GameStateHook";
import useFullscreen from "./FullscreenHook";
import HudMenu, { type KeywordEntry } from "./HudMenu";
import { usePopout } from "./HudPopout";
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

/** Corners pointing out, to go full screen, or in, to come back from it. */
const FullscreenIcon = ({ exit }: { exit: boolean }) => (
  <svg
    viewBox="0 0 16 16"
    width="0.8em"
    height="0.8em"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    aria-hidden="true"
  >
    <path d={exit ? "M6 1v5H1M10 1v5h5M15 10h-5v5M1 10h5v5" : "M1 6V1h5M10 1h5v5M15 10v5h-5M6 15H1v-5"} />
  </svg>
);

/** The menu's panels in the pop-out window, filling it. */
const popoutMenuStyle = { display: "flex", flexDirection: "column", gap: 8, padding: 10, color: "#111" } as const;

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

/** Props for {@link MenuBar}. */
interface MenuBarProps extends HeadsUpDisplayProps {
  /** The keyword entry, which the menu shows wherever it is. */
  keyword: KeywordEntry | undefined;
}

/**
 * The menu toggle, opening the menu below it, and the pop-out, which moves the menu to a window of its own; the
 * buttons hide while it's popped out, and come back when that window closes.
 */
function MenuBar({ keyword, ...props }: MenuBarProps) {
  const { gameData } = useGameData();
  const [menuOpen, setMenuOpen] = useState(false);
  const popout = usePopout(`${gameData.title}: menu`);
  return (
    <>
      {popout.root &&
        createPortal(
          <div style={popoutMenuStyle}>
            <HudMenu {...props} keyword={keyword} onDone={() => {}} />
          </div>,
          popout.root,
        )}
      {/* Hidden, not removed, while the menu is popped out, so the HUD layer can still measure it */}
      <div id="hud-left" style={{ ...barStyle, left: 10, display: popout.root ? "none" : "flex" }}>
        <button
          style={iconStyle}
          aria-label="Menu"
          title={menuOpen ? "Close the menu" : "Open the menu"}
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="hud-menu"
        >
          ☰
        </button>
        <button
          style={iconStyle}
          aria-label="Pop out"
          title="Open the menu in a window of its own, eg. on a second screen"
          onClick={() => {
            setMenuOpen(false);
            popout.open();
          }}
        >
          ⧉
        </button>
        {menuOpen && !popout.root && (
          <div id="hud-menu" style={menuStyle}>
            <HudMenu {...props} keyword={keyword} onDone={() => setMenuOpen(false)} />
          </div>
        )}
      </div>
    </>
  );
}

/**
 * The HUD: the menu bar top left; top right, recording while debugging, the fullscreen toggle, and Close, which
 * steps back from the challenge, stage or game showing after asking; and the keyword as it's typed, over the game.
 */
export default function HeadsUpDisplay(props: HeadsUpDisplayProps) {
  const { isFullscreen, toggle: toggleFullscreen, isFallback } = useFullscreen();
  const { gameState, setGameState } = useGameState();
  const { gameId } = useGameData();
  const navigate = useNavigate();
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
      <MenuBar {...props} keyword={keyword} />
      <div id="hud-right" style={{ ...barStyle, right: 10 }}>
        {props.debug && <RecordButtons />}
        <button
          style={iconStyle}
          aria-label={isFullscreen ? "Exit full screen" : "Full screen"}
          onClick={toggleFullscreen}
          aria-pressed={isFullscreen}
          title={isFallback ? FILL_VIEWPORT_HINT : isFullscreen ? "Exit full screen" : "Full screen"}
        >
          <FullscreenIcon exit={isFullscreen} />
        </button>
        <button
          style={iconStyle}
          aria-label="Close"
          title={closeStep(gameState).question.replace("?", "")}
          onClick={close}
        >
          ✕
        </button>
      </div>
    </>
  );
}
