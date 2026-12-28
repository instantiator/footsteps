import _ from "lodash";
import { useContext, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { MOTION_GAIN_RANGE, PLAYER_SCALE_RANGE, type NumberRange } from "../../config/AppConfig";
import useAppConfig from "../../providers/AppConfigHook";
import { useGameData } from "../../providers/GameDataHook";
import GuideButton from "../guide/GuideButton";
import HudCameraPanel from "./HudCameraPanel";
import HudClues from "./HudClues";
import HudNotes from "./HudNotes";
import HudManualTriggers from "./HudManualTriggers";
import { CompleteChallengeButton, FeedbackControls } from "./HudGameControls";
import { RecordButtons } from "./HudRecording";
import { gameCameraRequirement } from "./logic/GamePermissionUtils";
import { useGameState } from "../../providers/GameStateHook";
import { canReset, currentTarget, goTo, resetTo, sceneOptions } from "./logic/HudNavigation";
import { usePhotosensitive } from "./Photosensitivity";
import { PlayTestContext, type PlayTest } from "./PlayTestContext";
import { confirmed, hudControlStyle, hudSelectStyle } from "./HudStyles";

/** One group of the menu's controls, boxed as in the mock-up. */
const panelStyle = {
  margin: 0,
  minWidth: 0,
  border: "1px solid #0003",
  borderRadius: 8,
  padding: 8,
  display: "flex",
  flexDirection: "column",
  gap: 6,
} as const;

/** Controls side by side, sharing the panel's width. */
const rowStyle = { display: "flex", gap: 6 } as const;

/** A checkbox and its label, only as wide as the text, so a click beside it doesn't toggle it. */
const checkStyle = {
  ...hudControlStyle,
  display: "flex",
  alignSelf: "flex-start",
  alignItems: "center",
  gap: 6,
  padding: 0,
} as const;

/** A boxed group of controls. */
const Panel = ({ label, children }: { label: string; children: ReactNode }) => (
  <fieldset aria-label={label} style={panelStyle}>
    {children}
  </fieldset>
);

/** Props for {@link OperatorMenu}. */
export interface OperatorMenuProps {
  /** Whether the debug aids are showing. */
  debug: boolean;
  /** Switches the debug aids on or off; no checkbox without it. */
  onToggleDebug?: () => void;
  /** Called after an action that moves the game on, so an inline menu can close. */
  onDone: () => void;
  /** The keyword being typed, and what to do with it; no keyword entry without it. */
  keyword?: KeywordEntry;
}

/** The keyword the HUD's entry holds, whether it shows on screen, and how to submit it. */
export interface KeywordEntry {
  /** What has been typed so far. */
  text: string;
  /** Changes the text. */
  setText: (text: string) => void;
  /** Whether the typing shows over the game. */
  showTyping: boolean;
  /** Shows or hides the typing. */
  setShowTyping: (show: boolean) => void;
  /** Submits the text, and clears it. */
  submit: () => void;
}

/**
 * A keyword to answer the challenges on screen with, for a QR code that can't be read or a word the players shout, and
 * whether the typing shows over the game, for players spelling a word out.
 */
function KeywordPanel({ text, setText, showTyping, setShowTyping, submit }: KeywordEntry) {
  return (
    <Panel label="Keyword">
      <form
        style={rowStyle}
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <input
          aria-label="Keyword"
          placeholder="Enter keyword"
          style={{ ...hudControlStyle, flex: 1, minWidth: 0 }}
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" style={hudControlStyle} disabled={text.trim() === ""}>
          Submit
        </button>
      </form>
      <Check label="Show typing" checked={showTyping} onChange={() => setShowTyping(!showTyping)} />
      <HudManualTriggers />
      <CompleteChallengeButton />
    </Panel>
  );
}

/**
 * The game's scenes in a list, with Go to scene for one that can be reached, and Reset for one with solved
 * challenges, each after asking. Allow locked scenes, on at first, lets the operator go to a locked one too.
 */
function ScenePanel({ onDone }: Pick<OperatorMenuProps, "onDone">) {
  const { gameState, setGameState } = useGameState();
  const [allowLocked, setAllowLocked] = useState(true);
  const options = sceneOptions(gameState, allowLocked);
  const here = currentTarget(gameState);
  const at = JSON.stringify(here);
  // The operator's pick holds until the game moves on, then the list shows where it is now
  const [pick, setPick] = useState<{ at: string; index: number }>();
  const tracked = pick?.at === at ? pick.index : options.findIndex((option) => _.isEqual(option.target, here));
  // Keep a pick that is still allowed, else take the first that is, as stages unlock
  const index = options[tracked]?.disabled === false ? tracked : options.findIndex((option) => !option.disabled);
  const picked = options[index];
  const act = (question: string, change: typeof resetTo) => {
    if (!picked || !confirmed(`${question} ${picked.label.trim()}?`)) return;
    setGameState((state) => change(state, picked.target));
    onDone();
  };
  return (
    <Panel label="Scenes">
      <select
        aria-label="Pick a scene"
        style={hudSelectStyle}
        value={picked ? index : ""}
        disabled={!picked}
        onChange={(event) => setPick({ at, index: Number(event.target.value) })}
      >
        {options.map((option, i) => (
          <option key={i} value={i} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
      <div style={rowStyle}>
        <button
          style={{ ...hudControlStyle, flex: 1 }}
          disabled={!picked || !canReset(gameState, picked.target)}
          onClick={() => act("Reset", resetTo)}
        >
          Reset
        </button>
        <button
          style={{ ...hudControlStyle, flex: 1 }}
          disabled={!picked || !goTo(gameState, picked.target, allowLocked)}
          onClick={() => act("Go to", (state, target) => goTo(state, target, allowLocked) ?? state)}
        >
          Go to scene
        </button>
      </div>
      <Check label="Allow locked scenes" checked={allowLocked} onChange={() => setAllowLocked((allow) => !allow)} />
    </Panel>
  );
}

/** A labelled checkbox. */
const Check = ({ label, checked, onChange }: { label: string; checked: boolean; onChange: () => void }) => (
  <label style={checkStyle}>
    <input type="checkbox" checked={checked} onChange={onChange} />
    {label}
  </label>
);

/** The debug aids (with recording, while they are on), reduced flashing, and skipping reset scenes for a play-test. */
function SwitchesPanel({ debug, onToggleDebug }: Pick<OperatorMenuProps, "debug" | "onToggleDebug">) {
  const playTest = useContext(PlayTestContext);
  const [photosensitive, setPhotosensitive] = usePhotosensitive();
  return (
    <Panel label="Switches">
      {onToggleDebug && <Check label="Debug mode" checked={debug} onChange={onToggleDebug} />}
      {debug && <RecordButtons />}
      <Check label="Reduce flashing" checked={photosensitive} onChange={() => setPhotosensitive(!photosensitive)} />
      {playTest && (
        <Check
          label="Skip resets"
          checked={playTest.settings.skipResets}
          onChange={() => playTest.change({ skipResets: !playTest.settings.skipResets })}
        />
      )}
    </Panel>
  );
}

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
    <label style={{ ...hudControlStyle, display: "flex", justifyContent: "space-between", gap: 6, padding: 0 }}>
      {label}
      <input
        type="number"
        inputMode="decimal"
        min={range.min}
        max={range.max}
        step="0.05"
        value={text}
        aria-invalid={Number(text) < range.min || Number(text) > range.max || text.trim() === ""}
        style={{ ...hudControlStyle, width: "5em" }}
        onChange={(event) => apply(event.target.value)}
      />
    </label>
  );
}

/** Player scale and motion gain, to try a game at different scales; they start again from the settings after a reset. */
function FactorsPanel({ playTest }: { playTest: PlayTest }) {
  return (
    <Panel label="Player">
      <PlayTestFactor
        key={`playerScale-${playTest.resets}`}
        playTest={playTest}
        label="Player scale"
        range={PLAYER_SCALE_RANGE}
        setting="playerScale"
      />
      <PlayTestFactor
        key={`motionGain-${playTest.resets}`}
        playTest={playTest}
        label="Motion gain"
        range={MOTION_GAIN_RANGE}
        setting="motionGain"
      />
    </Panel>
  );
}

/**
 * The game guide (in a game that has one), Reset settings (play-test settings and debug, back to what the game started
 * with), and the ways out of the game, to the catalogue or its landing page, each after asking.
 */
function ActionsPanel() {
  const playTest = useContext(PlayTestContext);
  const { gameId, gameData } = useGameData();
  const navigate = useNavigate();
  const leave = (to: string) => confirmed("Close this game?") && navigate(to);
  const style = { ...hudControlStyle, flex: 1, padding: 10 };
  return (
    <Panel label="Actions">
      {gameData.gameGuide && <GuideButton gameId={gameId} style={hudControlStyle} />}
      {playTest && (
        <button style={hudControlStyle} onClick={() => confirmed("Reset the settings?") && playTest.reset()}>
          Reset settings
        </button>
      )}
      <div style={rowStyle}>
        <button style={style} onClick={() => leave("/")}>
          Return to games catalog
        </button>
        <button style={style} onClick={() => leave(`/game/${gameId}`)}>
          Return to landing page
        </button>
      </div>
    </Panel>
  );
}

/**
 * The menu's panels, top to bottom: the operator's notes for the challenge shown, the scenes to go to or reset, a
 * keyword to answer with (and manual triggers, and completing the challenge), the clue scrolls to show again or
 * dismiss, a reward or sound to play, the switches, the camera (in a game that uses one), the play-test factors, and
 * the actions: the guide, Reset settings and the ways out of the game.
 */
export default function OperatorMenu({ debug, onToggleDebug, onDone, keyword }: OperatorMenuProps) {
  const playTest = useContext(PlayTestContext);
  const { gameData } = useGameData();
  const camera = !useAppConfig().noCamera && gameCameraRequirement(gameData) !== false;
  return (
    <>
      <Panel label="Operator notes">
        <HudNotes />
      </Panel>
      <ScenePanel onDone={onDone} />
      {keyword && <KeywordPanel {...keyword} />}
      <Panel label="Clue scrolls">
        <HudClues />
      </Panel>
      <Panel label="Feedback">
        <FeedbackControls />
      </Panel>
      <SwitchesPanel debug={debug} onToggleDebug={onToggleDebug} />
      {camera && (
        <Panel label="Camera">
          <HudCameraPanel />
        </Panel>
      )}
      {playTest && <FactorsPanel playTest={playTest} />}
      <ActionsPanel />
    </>
  );
}
