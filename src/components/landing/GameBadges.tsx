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
      {progress !== undefined && (
        <span
          className="game-progress"
          role="img"
          aria-label={`${progress}% complete`}
          title={`${progress}% complete`}
          style={{ background: `conic-gradient(#3f8f3f ${progress}%, #d6e8d2 0)` }}
        />
      )}
    </div>
  );
}
