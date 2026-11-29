/**
 * How players are drawn and moved compared with life, saved per camera configuration on the calibration page
 * (camera session 2, G14). A URL query still overrides them, for trying settings out.
 */
import { MOTION_GAIN_RANGE, PLAYER_SCALE_RANGE, type AppConfig, type NumberRange } from "../../config/AppConfig";

/** How players are drawn and moved compared with life. */
export type PlayerScaling = Pick<AppConfig, "playerScale" | "motionGain">;

/** Players drawn life-size, moving as far as they walk: the defaults. */
export const LIFE_SIZE: PlayerScaling = { playerScale: 1, motionGain: 1 };

/** Whether a number is in a range. */
const within = (value: unknown, { min, max }: NumberRange): boolean =>
  typeof value === "number" && value >= min && value <= max;

/** Whether a value is a sensible player scaling. */
export const isPlayerScaling = (value: unknown): value is PlayerScaling =>
  typeof value === "object" &&
  value !== null &&
  within((value as Record<string, unknown>).playerScale, PLAYER_SCALE_RANGE) &&
  within((value as Record<string, unknown>).motionGain, MOTION_GAIN_RANGE);

/** A player scaling as the player types it. */
export type PlayerScalingText = Record<keyof PlayerScaling, string>;

/** A player scaling as text to edit. */
export const textOfPlayerScaling = ({ playerScale, motionGain }: PlayerScaling): PlayerScalingText => ({
  playerScale: String(playerScale),
  motionGain: String(motionGain),
});

/** What the player typed, or "invalid" if either is blank or out of range, which can't be saved. */
export const playerScalingOfText = (text: PlayerScalingText): PlayerScaling | "invalid" => {
  const scaling = { playerScale: Number(text.playerScale), motionGain: Number(text.motionGain) };
  const blank = text.playerScale.trim() === "" || text.motionGain.trim() === "";
  return !blank && isPlayerScaling(scaling) ? scaling : "invalid";
};
