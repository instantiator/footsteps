import type { GameSpinAwayOptions } from "../../../entities/data/scenes/GameEffectData";
import type { ScreenPoint } from "./EffectTargets";

/** A size on screen. */
export interface ScreenSize {
  /** Across. */
  width: number;
  /** Down. */
  height: number;
}

/**
 * How far something must travel in a direction to be fully off the scene, centre first.
 * @param centre where its centre is, with the scene's top left at 0, 0
 * @param radius the furthest any of it reaches from its centre, as it arrives, allowing for zoom and rotation
 * @param degrees 0 is straight up, 90 is right, and -90 is left
 */
export const offscreenDistance = (
  centre: ScreenPoint,
  radius: number,
  degrees: number,
  { width, height }: ScreenSize,
): number => {
  const radians = (degrees * Math.PI) / 180;
  const across = Math.sin(radians);
  const down = -Math.cos(radians);
  const toEdge = (from: number, size: number, direction: number) => {
    if (direction === 0) return Infinity;
    return ((direction > 0 ? size - from : from) + radius) / Math.abs(direction);
  };
  return Math.min(toEdge(centre.x, width, across), toEdge(centre.y, height, down));
};

/** Which way something spins away, and how far it turns. */
export interface SpinAwayPath {
  /** The direction it leaves in: 0 is straight up, 90 is right, and -90 is left. */
  degrees: number;
  /** How far it turns on the way, in degrees; negative is anticlockwise. */
  turn: number;
}

/** The direction something spins away in, and how far it turns, picked at random within its options. */
export const spinAwayPath = (
  { angle, rotations = 2 }: GameSpinAwayOptions,
  random: () => number = Math.random,
): SpinAwayPath => {
  const { min, max } = angle ?? { min: -60, max: 60 };
  const degrees = min + random() * (max - min);
  const turn = rotations * 360 * (random() < 0.5 ? -1 : 1);
  return { degrees, turn };
};

/** Keyframes per whole turn, when it turns about a point other than its origin. */
const STEPS_PER_TURN = 36;

/**
 * The movement of a spin away, from rest: `distance` pixels along its path's direction, turning as far as it says, and
 * growing to `zoom`. It turns and grows about its origin, or, given `pivot`, about that point instead, as an offset
 * from its origin: each keyframe then moves it back by as much as turning about the origin moved the pivot, with
 * enough keyframes that it never strays between them. Callers add how it fades.
 */
export const spinAwayKeyframes = (
  { degrees, turn }: SpinAwayPath,
  distance: number,
  zoom: number,
  pivot: ScreenPoint = { x: 0, y: 0 },
): Keyframe[] => {
  const radians = (degrees * Math.PI) / 180;
  const pivoting = pivot.x !== 0 || pivot.y !== 0;
  const steps = pivoting ? Math.max(1, Math.ceil((Math.abs(turn) / 360) * STEPS_PER_TURN)) : 1;
  return Array.from({ length: steps + 1 }, (_, step) => {
    const progress = step / steps;
    const angle = (turn * progress * Math.PI) / 180;
    const scale = 1 + (zoom - 1) * progress;
    // Where turning and growing about the origin takes the pivot, less where it was
    const moved = {
      x: scale * (pivot.x * Math.cos(angle) - pivot.y * Math.sin(angle)) - pivot.x,
      y: scale * (pivot.x * Math.sin(angle) + pivot.y * Math.cos(angle)) - pivot.y,
    };
    const x = Math.sin(radians) * distance * progress - moved.x;
    const y = -Math.cos(radians) * distance * progress - moved.y;
    return { translate: `${x}px ${y}px`, rotate: `${turn * progress}deg`, scale: String(scale) };
  });
};
