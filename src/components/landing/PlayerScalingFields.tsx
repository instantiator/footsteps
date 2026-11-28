import { MOTION_GAIN_RANGE, PLAYER_SCALE_RANGE, type NumberRange } from "../../config/AppConfig";
import type { PlayerScalingText } from "../camera/PlayerScaling";

/** Props for {@link PlayerScalingFields}. */
interface PlayerScalingFieldsProps {
  /** The scaling as typed. */
  text: PlayerScalingText;
  /** Whether what's typed can't be saved: a field is blank or out of range. */
  invalid: boolean;
  /** Called with the scaling as typed. */
  onChange: (text: PlayerScalingText) => void;
}

/** One factor, with what it does. */
function FactorField({
  label,
  range,
  value,
  onChange,
}: {
  label: string;
  range: NumberRange;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="decimal"
        min={range.min}
        max={range.max}
        step="0.1"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      ×
    </label>
  );
}

/**
 * How players are drawn and moved compared with life: 1 and 1 draw them life-size, moving as far as they walk. A
 * smaller player gives a sense of space, and items marked as player-sized, like the demo's doors, shrink with them.
 */
export default function PlayerScalingFields({ text, invalid, onChange }: PlayerScalingFieldsProps) {
  return (
    <fieldset className="calibration-size">
      <legend>Player scale and motion</legend>
      <FactorField
        label="Player size"
        range={PLAYER_SCALE_RANGE}
        value={text.playerScale}
        onChange={(playerScale) => onChange({ ...text, playerScale })}
      />
      <FactorField
        label="Motion gain"
        range={MOTION_GAIN_RANGE}
        value={text.motionGain}
        onChange={(motionGain) => onChange({ ...text, motionGain })}
      />
      {invalid ? (
        <p role="alert">
          Player size must be {PLAYER_SCALE_RANGE.min} to {PLAYER_SCALE_RANGE.max}, and motion gain{" "}
          {MOTION_GAIN_RANGE.min} to {MOTION_GAIN_RANGE.max}.
        </p>
      ) : (
        <p>
          <strong>Player size</strong> draws players smaller or larger than life. <strong>Motion gain</strong> moves
          them further than they walk. Leave both at 1 for life-size.
        </p>
      )}
    </fieldset>
  );
}
