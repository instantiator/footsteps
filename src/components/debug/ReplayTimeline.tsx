import { useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import type { RecordedFrameEntry, RecordedRule, Recording } from "../../debug/RecordingFormat";
import { describeRule, playerBars, type PlayerBar, type Whereabouts } from "../../debug/ReplayTimeline";

/** Each place's colour on a player's bar. */
const COLOURS: Record<Whereabouts, string> = {
  playing: "#3b6fd4",
  spectator: "#9a8fb5",
  held: "#e0a030",
  frozen: "#36b5c9",
  leaving: "#d2453b",
};

/** A bar's track: the whole recording, light where the player wasn't seen. */
const trackStyle: CSSProperties = {
  position: "relative",
  height: "12px",
  background: "#f0f0f0",
  border: "1px solid #999",
  marginBottom: "0.6rem",
};

/** The step buttons, large enough to press quickly. */
const stepStyle: CSSProperties = { padding: "0.3rem 0.9rem", fontSize: "1rem" };

/** Where a time falls across the timeline, as a CSS percentage. */
const across = (ms: number, durationMs: number) => `${(Math.min(Math.max(ms / durationMs, 0), 1) * 100).toFixed(3)}%`;

/** Props for {@link ReplayTimeline}. */
interface ReplayTimelineProps {
  recording: Recording;
  /** The frame shown, if the video has reached one. */
  frame?: RecordedFrameEntry;
  /** The recording's length, in milliseconds. */
  durationMs: number;
  /** Moves the video to a time, in milliseconds. */
  onSeek: (ms: number) => void;
  /** Moves the video to the recorded frame before (-1) or after (1) the one shown. */
  onStep: (by: number) => void;
}

/** One player's bar: their label, and each stretch they were seen, coloured by where they were. */
function PlayerBarRow({ bar: { id, number, segments }, durationMs }: { bar: PlayerBar; durationMs: number }) {
  return (
    <div className="replay-bar" data-player-id={id}>
      <div>{number === undefined ? `Person #${id}` : `Player ${number}`}</div>
      <div style={trackStyle}>
        {segments.map(({ fromMs, toMs, where }) => (
          <span
            key={fromMs}
            data-where={where}
            title={`${where}, ${(fromMs / 1000).toFixed(1)}–${(toMs / 1000).toFixed(1)} s`}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: across(fromMs, durationMs),
              width: across(toMs - fromMs, durationMs),
              background: COLOURS[where],
            }}
          />
        ))}
      </div>
    </div>
  );
}

/** A tick for each rule the game fired, titled with what it was. */
function RulesRow({ rules, durationMs }: { rules: RecordedRule[]; durationMs: number }) {
  return (
    <>
      <div>Rules fired</div>
      <div id="replay-rules" style={{ ...trackStyle, background: "none", border: 0, borderBottom: "1px solid #999" }}>
        {rules.map((rule, index) => (
          <span
            key={index}
            className="replay-rule"
            title={`${(rule.atMs / 1000).toFixed(2)} s: ${describeRule(rule)}`}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              width: "2px",
              left: across(rule.atMs, durationMs),
              background: "#555",
            }}
          />
        ))}
      </div>
    </>
  );
}

/** The previous and next frame buttons, the frame shown between them, and what the bars' colours mean. */
function StepBar({ shown, frames, onStep }: { shown: number; frames: number; onStep: (by: number) => void }) {
  return (
    <p style={{ display: "flex", gap: "0.6rem", alignItems: "center", margin: "0.4rem 0" }}>
      <button type="button" aria-label="Previous frame" style={stepStyle} onClick={() => onStep(-1)}>
        &lt;
      </button>
      <span id="replay-frame-count">
        Frame {shown} / {frames}
      </span>
      <button type="button" aria-label="Next frame" style={stepStyle} onClick={() => onStep(1)}>
        &gt;
      </button>
      <span style={{ marginLeft: "auto", fontSize: "0.85em" }}>
        {Object.entries(COLOURS).map(([where, colour]) => (
          <span key={where} style={{ marginLeft: "0.8em" }}>
            <span style={{ display: "inline-block", width: "0.8em", height: "0.8em", background: colour }} /> {where}
          </span>
        ))}
      </span>
    </p>
  );
}

/**
 * Dragging across the timeline: the time the marker is dragged to, and the handlers that move it and, on dropping it,
 * seek the video there.
 */
const useMarkerDrag = (durationMs: number, onSeek: (ms: number) => void) => {
  const track = useRef<HTMLDivElement>(null);
  const [dragMs, setDragMs] = useState<number>();
  const timeAt = (event: PointerEvent) => {
    const box = track.current!.getBoundingClientRect();
    return Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1) * durationMs;
  };
  const handlers = {
    onPointerDown: (event: PointerEvent<HTMLDivElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragMs(timeAt(event));
    },
    onPointerMove: (event: PointerEvent) => {
      if (dragMs !== undefined) setDragMs(timeAt(event));
    },
    onPointerUp: (event: PointerEvent) => {
      if (dragMs === undefined) return;
      setDragMs(undefined);
      onSeek(timeAt(event));
    },
    onPointerCancel: () => setDragMs(undefined),
  };
  return { track, dragMs, handlers };
};

/**
 * Below the videos, a bar per player seen, coloured by where they were, a tick per rule fired, and a frame marker
 * across them in step with the video. Dragging the marker and dropping it moves the video there.
 */
export default function ReplayTimeline({ recording, frame, durationMs, onSeek, onStep }: ReplayTimelineProps) {
  const bars = useMemo(() => playerBars(recording.frames, durationMs), [recording.frames, durationMs]);
  const { track, dragMs, handlers } = useMarkerDrag(durationMs, onSeek);
  const shown = frame ? frame.index + 1 : 0;
  return (
    <section
      id="replay-timeline"
      style={{ border: "1px solid #999", borderRadius: "8px", padding: "0.6rem 1rem", margin: "1rem 0" }}
    >
      <div
        ref={track}
        style={{ position: "relative", touchAction: "none", cursor: "ew-resize", userSelect: "none" }}
        {...handlers}
      >
        {bars.map((bar) => (
          <PlayerBarRow key={bar.id} bar={bar} durationMs={durationMs} />
        ))}
        <RulesRow rules={recording.rules} durationMs={durationMs} />
        <div
          id="replay-marker"
          role="slider"
          tabIndex={0}
          aria-label="Frame"
          aria-valuemin={0}
          aria-valuemax={recording.frames.length}
          aria-valuenow={shown}
          onKeyDown={(event) => {
            const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
            if (by) onStep(by);
          }}
          style={{
            position: "absolute",
            top: 0,
            bottom: 0,
            left: across(dragMs ?? frame?.videoMs ?? 0, durationMs),
            width: "2px",
            marginLeft: "-1px",
            background: "#d00",
          }}
        />
      </div>
      <StepBar shown={shown} frames={recording.frames.length} onStep={onStep} />
    </section>
  );
}
