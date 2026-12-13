import type { CropPlacement } from "./FloorGeometry";
import type { FrameStats } from "./FrameStats";
import type { PersonReadout } from "./Spectators";

/** Each person found, as "P1 player (42, 87) off 0" or "spectator (50, 112) off 12 → player in 180 ms". */
const PeopleReadout = ({ people }: { people: PersonReadout[] }) => (
  <output
    className="vision-people"
    style={{ display: "block", padding: "2px 6px", background: "#000a", color: "#fff" }}
  >
    {people.map(({ id, number, role, position, offBy, pendingMs }) => (
      <div key={id} data-person-id={id} data-role={role} data-off-by={offBy.toFixed(1)}>
        {number === undefined ? `#${id}` : `P${number}`} {role}
        {position && ` (${position.x.toFixed(0)}, ${position.y.toFixed(0)})`} off {offBy.toFixed(1)}
        {pendingMs !== undefined && ` → ${role === "spectator" ? "player" : "spectator"} in ${pendingMs.toFixed(0)} ms`}
      </div>
    ))}
  </output>
);

/** The loop's frame rate, the time each step takes, and what the frame found; benchmarks read the data attributes. */
const FrameStatsReadout = ({ stats }: { stats: FrameStats }) => (
  <output
    className="vision-stats"
    data-fps={stats.fps.toFixed(1)}
    data-inference-ms={stats.inferenceMs.toFixed(1)}
    data-track-ms={stats.trackMs.toFixed(1)}
    data-monitor-ms={stats.monitorMs.toFixed(1)}
    data-draw-ms={stats.drawMs.toFixed(1)}
    data-people={stats.people}
    data-hands={stats.hands}
    data-feet={stats.feet}
    data-coverage={stats.coverage.toFixed(1)}
    data-reach={stats.reach.toFixed(1)}
    style={{ display: "block", padding: "2px 6px", background: "#000a", color: "#fff" }}
  >
    {stats.fps.toFixed(1)} fps · {stats.inferenceMs.toFixed(0)} ms · {stats.people} people · {stats.hands} hands ·{" "}
    {stats.feet} feet
  </output>
);

/**
 * Pins the readouts to the screen's top left, which is not the camera image's when a 2.5D scene enlarges the image
 * (camera session 2, G9). Percentages are of the image's box, so the screen's corner is minus its offset over its size.
 * They run along the top on one line between the HUD's bars (`--hud-left` and `--hud-width`, of the game view, a
 * size container), wrapping only where they'd reach the right one.
 */
const readoutsCorner = (crop: CropPlacement | undefined): React.CSSProperties => ({
  position: "absolute",
  width: "max-content",
  marginLeft: "calc(var(--hud-left, 0px) + 8px)",
  maxWidth: "calc(100cqw - var(--hud-left, 0px) - var(--hud-width, 0px) - 16px)",
  left: `${(-(crop?.left ?? 0) / (crop?.width ?? 1)) * 100}%`,
  top: `${(-(crop?.top ?? 0) / (crop?.height ?? 1)) * 100}%`,
});

/** The debug readouts over the camera image: the frame's stats and the people found, along the top of the screen. */
export default function VisionReadouts({
  stats,
  people,
  crop,
}: {
  stats: FrameStats | null;
  people: PersonReadout[] | null;
  crop: CropPlacement | undefined;
}) {
  return (
    <div className="vision-readouts" style={readoutsCorner(crop)}>
      {stats && <FrameStatsReadout stats={stats} />}
      {people && <PeopleReadout people={people} />}
    </div>
  );
}
