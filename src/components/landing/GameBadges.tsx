import MusicNoteIcon from "@mui/icons-material/MusicNote";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import VideocamIcon from "@mui/icons-material/Videocam";
import VolumeUpIcon from "@mui/icons-material/VolumeUp";
import type { GameData } from "../../entities/data/GameData";
import type { GameState } from "../../entities/state/GameState";
import { gameIndicators } from "../core/logic/GameBadgeUtils";

/** The icon indicators, in the order they show, with what each says. */
const ICONS = [
  { key: "camera", Icon: VideocamIcon, label: "Needs a camera" },
  { key: "music", Icon: MusicNoteIcon, label: "Music" },
  { key: "sfx", Icon: VolumeUpIcon, label: "Sound effects" },
  { key: "qr", Icon: QrCode2Icon, label: "Uses printed QR codes" },
] as const;

/** The length round the pie's middle ring, which a stroke as wide as the pie draws as a slice. */
const RING = 2 * Math.PI * 8;

/** How much of a saved game is done, as a pie filling clockwise from the top. */
function ProgressPie({ progress }: { progress: number }) {
  const label = `${progress}% complete`;
  return (
    <svg className="game-progress" viewBox="0 0 32 32" role="img" aria-label={label}>
      <title>{label}</title>
      <circle cx="16" cy="16" r="16" fill="#d6e8d2" />
      <circle
        cx="16"
        cy="16"
        r="8"
        fill="none"
        stroke="#3f8f3f"
        strokeWidth="16"
        strokeDasharray={`${(progress / 100) * RING} ${RING}`}
        transform="rotate(-90 16 16)"
      />
    </svg>
  );
}

/** A game's indicators in a row: its scene modes, icons for what it uses, and a pie of a saved game's progress. */
export default function GameBadges({ gameData, saved }: { gameData: GameData; saved?: GameState }) {
  const indicators = gameIndicators(gameData, saved);
  const { progress } = indicators;
  return (
    <div className="game-indicators">
      <ul className="game-badges" aria-label="About this game">
        {indicators.modes.map((mode) => (
          <li key={mode} title={`${mode} scenes`}>
            {mode}
          </li>
        ))}
        {ICONS.filter(({ key }) => indicators[key]).map(({ key, Icon, label }) => (
          <li key={key} className="game-badge-icon" title={label} aria-label={label}>
            <Icon fontSize="inherit" aria-hidden />
          </li>
        ))}
      </ul>
      {progress !== undefined && <ProgressPie progress={progress} />}
    </div>
  );
}
