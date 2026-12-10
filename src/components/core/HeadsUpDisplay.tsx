import { useContext, useState } from "react";
import { MOTION_GAIN_RANGE, PLAYER_SCALE_RANGE, type NumberRange } from "../../config/AppConfig";
import { PlayTestContext, type PlayTest, type PlayTestSettings } from "./PlayTestContext";
import { useNavigate } from "react-router";
import { useGameData } from "../../providers/GameDataHook";
import { useGameState } from "../../providers/GameStateHook";
import useFullscreen from "./FullscreenHook";
import { usePhotosensitive } from "./Photosensitivity";

/** Where the browser has no fullscreen, what the button does instead, and how to get the real thing. */
const FILL_VIEWPORT_HINT =
  "This browser can't go full screen, so the game fills the window instead. To play without the browser's bars, add this page to your Home Screen and open it from there.";
import { withoutFocus } from "./logic/GameStateUtils";
import {
  goTo,
  goToOptions,
  resetOptions,
  resetTo,
  type ChallengeRef,
  type GoToTarget,
  type HudOption,
} from "./logic/HudNavigation";
import { getRenderMode } from "./logic/RenderDataUtils";
import { useRecorder } from "../../debug/RecorderContext";

/**
 * The HUD buttons' shared look: small and snug, so they take little of the game's space, and in the app's font
 * rather than the game's.
 */
const buttonStyle = { margin: 0, padding: 5, fontSize: "0.75em", fontFamily: "var(--app-font)", lineHeight: "normal" };

/** Props for {@link HeadsUpDisplay}. */
interface HeadsUpDisplayProps {
  /** Whether the debug aids are showing. */
  debug: boolean;
  /** Switches the debug aids on or off; no button without it. */
  onToggleDebug?: () => void;
}

/** The HUD's panel: a frosted strip along the top right, its controls in a row that wraps on narrow screens. */
const panelStyle = {
  background: "#ffffff22",
  backdropFilter: "blur(4px)",
  padding: "10px",
  borderBottomLeftRadius: "10px",
  display: "flex",
  flexFlow: "row wrap",
  justifyContent: "flex-end",
  alignItems: "center",
  gap: "5px",
} as const;

/** "Close challenge" while a stage is open, and "To title" when the game has a title screen that isn't showing. */
function LeaveButtons() {
  const { gameState, setGameState } = useGameState();
  const showCloseChallengeButton = getRenderMode(gameState) === "stage";
  const showTitleReturnButton =
    gameState.current.overviewScene !== "game-overview-title" &&
    gameState.gameData.scenes.some((d) => d.purpose === "game-overview-title");
  const show = (current: Partial<typeof gameState.current>) =>
    setGameState(withoutFocus({ ...gameState, current: { ...gameState.current, ...current } }));
  return (
    <>
      {showCloseChallengeButton && (
        <button style={buttonStyle} onClick={() => show({ stageId: null })}>
          Close challenge
        </button>
      )}
      {showTitleReturnButton && (
        <button style={buttonStyle} onClick={() => show({ overviewScene: "game-overview-title", stageId: null })}>
          To title
        </button>
      )}
    </>
  );
}

/** Props for {@link HudPicker}. */
interface HudPickerProps<T> {
  /** Names the list, for screen readers and tests. */
  label: string;
  /** What the list offers. */
  options: HudOption<T>[];
  /** The button's text. */
  action: string;
  /** Called with the picked entry's target. */
  onPick: (target: T) => void;
}

/** A list and a button that acts on the picked entry; both are disabled while nothing can be picked. */
function HudPicker<T>({ label, options, action, onPick }: HudPickerProps<T>) {
  const [chosen, setChosen] = useState(0);
  // Keep a pick that is still allowed, else take the first that is, as entries complete and unlock
  const index = options[chosen]?.disabled === false ? chosen : options.findIndex((option) => !option.disabled);
  const none = index < 0;
  return (
    <span style={{ display: "inline-flex", gap: 2 }}>
      <select
        aria-label={label}
        style={buttonStyle}
        value={none ? "" : index}
        disabled={none}
        onChange={(event) => setChosen(Number(event.target.value))}
      >
        {none && <option value="">Nothing to {action.toLowerCase()}</option>}
        {options.map((option, i) => (
          <option key={i} value={i} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      <button style={buttonStyle} disabled={none} onClick={() => onPick(options[index].target)}>
        {action}
      </button>
    </span>
  );
}

/** The menu's panel, hung below the HUD's row so it covers nothing until opened. */
const menuStyle = {
  ...panelStyle,
  position: "absolute",
  top: "100%",
  right: 0,
  flexDirection: "column",
  alignItems: "stretch",
  borderRadius: "0 0 0 10px",
} as const;

/** A play-test factor as the tester types it; it applies as soon as it is a number in its range. */
function PlayTestFactor({
  playTest,
  label,
  range,
  setting,
}: {
  playTest: PlayTest;
  label: string;
  range: NumberRange;
  setting: "playerScale" | "motionGain";
}) {
  const [text, setText] = useState(String(playTest.settings[setting]));
  const apply = (typed: string) => {
    setText(typed);
    const value = Number(typed);
    if (typed.trim() !== "" && value >= range.min && value <= range.max) playTest.change({ [setting]: value });
  };
  return (
    <label style={{ ...buttonStyle, display: "flex", justifyContent: "space-between", gap: 6, color: "#fff" }}>
      {label}
      <input
        type="number"
        inputMode="decimal"
        min={range.min}
        max={range.max}
        step="0.05"
        value={text}
        aria-invalid={Number(text) < range.min || Number(text) > range.max || text.trim() === ""}
        style={{ ...buttonStyle, width: "5em" }}
        onChange={(event) => apply(event.target.value)}
      />
    </label>
  );
}

/**
 * Skipping reset scenes, and player size and motion gain, to try a game quickly and at different scales during a
 * play-test, and a reset of them and the debug aids to what the game started with. Fields start again from the
 * settings after a reset.
 */
function PlayTestFields({ onDone }: { onDone: () => void }) {
  const playTest = useContext(PlayTestContext);
  if (!playTest) return null;
  const factor = (
    setting: keyof Pick<PlayTestSettings, "playerScale" | "motionGain">,
    label: string,
    range: NumberRange,
  ) => (
    <PlayTestFactor
      key={`${setting}-${playTest.resets}`}
      playTest={playTest}
      label={label}
      range={range}
      setting={setting}
    />
  );
  const { skipResets } = playTest.settings;
  return (
    <>
      <button
        style={buttonStyle}
        aria-pressed={skipResets}
        onClick={() => {
          playTest.change({ skipResets: !skipResets });
          onDone();
        }}
      >
        {skipResets ? "Skip resets off" : "Skip resets on"}
      </button>
      {factor("playerScale", "Player size", PLAYER_SCALE_RANGE)}
      {factor("motionGain", "Motion gain", MOTION_GAIN_RANGE)}
      <button
        style={buttonStyle}
        onClick={() => {
          playTest.reset();
          onDone();
        }}
      >
        Reset play-test settings
      </button>
    </>
  );
}

/** Props for {@link HudMenu}. */
interface HudMenuProps extends HeadsUpDisplayProps {
  /** Closes the menu, after any of its actions. */
  onDone: () => void;
}

/**
 * The menu's contents: Go to anywhere in the game (or out to the catalogue or its landing page), Reset a solved
 * challenge, switch the debug aids, and change the player's size and motion gain for a play-test.
 */
function HudMenu({ debug, onToggleDebug, onDone }: HudMenuProps) {
  const { gameState, setGameState } = useGameState();
  const { gameId } = useGameData();
  const navigate = useNavigate();
  const [photosensitive, setPhotosensitive] = usePhotosensitive();
  const go = (target: GoToTarget) => {
    if (target.kind === "catalogue") navigate("/");
    else if (target.kind === "game") navigate(`/game/${gameId}`);
    else setGameState((state) => goTo(state, target) ?? state);
    onDone();
  };
  const reset = (target: ChallengeRef) => {
    setGameState((state) => resetTo(state, target));
    onDone();
  };
  return (
    <div id="hud-menu" style={menuStyle}>
      <HudPicker label="Go to" options={goToOptions(gameState)} action="Go" onPick={go} />
      <HudPicker label="Reset" options={resetOptions(gameState)} action="Reset" onPick={reset} />
      {onToggleDebug && (
        <button
          style={buttonStyle}
          onClick={() => {
            onToggleDebug();
            onDone();
          }}
          aria-pressed={debug}
        >
          {debug ? "Debug off" : "Debug on"}
        </button>
      )}
      <button
        style={buttonStyle}
        onClick={() => {
          setPhotosensitive(!photosensitive);
          onDone();
        }}
        aria-pressed={photosensitive}
      >
        {photosensitive ? "Reduce flashing: on" : "Reduce flashing: off"}
      </button>
      <PlayTestFields onDone={onDone} />
    </div>
  );
}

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
          <output style={{ ...buttonStyle, color: "#e00", fontWeight: "bold" }}>Recording in {secondsLeft}…</output>
          <output className="recording-countdown" aria-hidden="true" style={countdownStyle}>
            {secondsLeft}
          </output>
        </>
      )}
      {state === "recording" || state === "counting" ? (
        <>
          {state === "recording" && (
            <output style={{ ...buttonStyle, color: "#e00", fontWeight: "bold" }}>
              ● Recording {minutesAndSeconds(elapsedMs)}
            </output>
          )}
          <button style={buttonStyle} onClick={() => void recorder.stop()}>
            Stop
          </button>
        </>
      ) : (
        <button style={buttonStyle} onClick={() => void recorder.record()} disabled={!canRecord}>
          Record
        </button>
      )}
      {state === "held" && (
        <button style={buttonStyle} onClick={() => void recorder.download()}>
          Download
        </button>
      )}
    </>
  );
}

/**
 * The HUD: a Menu (Go to, Reset and the debug aids), recording while debugging, buttons to leave the current challenge or return to the title
 * screen when either applies, and the fullscreen toggle.
 */
export default function HeadsUpDisplay(props: HeadsUpDisplayProps) {
  const { isFullscreen, toggle: toggleFullscreen, isFallback } = useFullscreen();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <div style={{ ...panelStyle, position: "relative" }}>
      <button
        style={buttonStyle}
        onClick={() => setMenuOpen((open) => !open)}
        aria-expanded={menuOpen}
        aria-controls="hud-menu"
      >
        Menu
      </button>
      {menuOpen && <HudMenu {...props} onDone={() => setMenuOpen(false)} />}
      {props.debug && <RecordButtons />}
      <LeaveButtons />
      <button
        style={buttonStyle}
        onClick={toggleFullscreen}
        aria-pressed={isFullscreen}
        title={isFallback ? FILL_VIEWPORT_HINT : undefined}
      >
        {isFullscreen ? "Exit full screen" : "Full screen"}
      </button>
    </div>
  );
}
