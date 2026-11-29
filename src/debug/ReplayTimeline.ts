/**
 * The replay page's timeline: when each player was seen during a recording, and where they were, so a moment worth
 * looking at stands out (camera session 2, G13).
 */
import type { RecordedFrameEntry, RecordedRule } from "./RecordingFormat";

/** Where a player was in a frame: playing, watching, held by the tracker, frozen, or leaving the game. */
export type Whereabouts = "playing" | "spectator" | "held" | "frozen" | "leaving";

/** A stretch of the recording a player spent in one place. */
export interface Segment {
  /** When it started, in milliseconds from the video's start. */
  fromMs: number;
  /** When it ended, in milliseconds from the video's start. */
  toMs: number;
  /** Where they were. */
  where: Whereabouts;
}

/** One player's bar: who they were, and each stretch they were seen. */
export interface PlayerBar {
  /** Their tracking id. */
  id: number;
  /** Their player number, the last they had, if they had one. */
  number?: number;
  /** When they were seen, in order; gaps are when they weren't. */
  segments: Segment[];
}

/** Where a recorded player was: their game state wins over their role, as it says they are out of play. */
const whereabouts = (
  { role }: RecordedFrameEntry["players"][number],
  state: RecordedFrameEntry["states"][number] | undefined,
): Whereabouts => {
  if (state === "leaving" || state === "removed") return "leaving";
  if (state === "frozen") return "frozen";
  return role === "player" ? "playing" : role;
};

/**
 * A bar for each player seen in a recording, in the order they were first seen. Each frame stands until the next, and
 * the last until `endMs`; neighbouring frames in the same place join into one segment.
 */
export const playerBars = (frames: RecordedFrameEntry[], endMs: number): PlayerBar[] => {
  const bars = new Map<number, PlayerBar>();
  frames.forEach((frame, index) => {
    const toMs = frames[index + 1]?.videoMs ?? Math.max(endMs, frame.videoMs);
    for (const player of frame.players) {
      const bar = bars.get(player.id) ?? { id: player.id, segments: [] };
      bars.set(player.id, bar);
      if (player.number !== undefined) bar.number = player.number;
      const where = whereabouts(player, frame.states[player.id]);
      const last = bar.segments.at(-1);
      if (last && last.where === where && last.toMs === frame.videoMs) last.toMs = toMs;
      else bar.segments.push({ fromMs: frame.videoMs, toMs, where });
    }
  });
  return [...bars.values()];
};

/** The rules fired after the frame before this one, up to this one; all those up to it for the first frame. */
export const rulesAt = (rules: RecordedRule[], frames: RecordedFrameEntry[], frame: RecordedFrameEntry) => {
  const after = frames[frame.index - 1]?.videoMs ?? -Infinity;
  return rules.filter(({ atMs }) => atMs > after && atMs <= frame.videoMs);
};

/** A rule as a line: where it is, what it was waiting for, and who fired it. */
export const describeRule = ({ scope, ruleIndex, on, element, interaction, player }: RecordedRule): string =>
  [
    `${scope} › rules[${ruleIndex}]`,
    Object.keys(on).join("/"),
    interaction && `${interaction}${element ? ` on #${element}` : ""}`,
    player !== undefined && `by player ${player}`,
  ]
    .filter(Boolean)
    .join(", ");
