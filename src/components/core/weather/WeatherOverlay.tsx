import { useEffect, useRef, useState, type RefObject } from "react";
import { viewportToFloor, type FloorView } from "../../camera/FloorGeometry";
import type { FloorScale } from "../../camera/FloorSize";
import type { Point } from "../../../vision/VisionTypes";
import { useSafeMotion } from "../Photosensitivity";
import { drawFog } from "./WeatherFog";
import { easeLevels, frameStep, noLevels, useFloorScale, type ShownWeather, type WeatherLevels } from "./WeatherLayers";
import { darkness, flashAt, flashStyle, nextFlashMs } from "./WeatherProfiles";
import { view25D, view2D } from "./WeatherView";

/** The kinds of weather drawn over the whole scene rather than as particles. */
const OVERLAY_TYPES = ["dark", "fog", "stormy"] as const;

/** How tall a player stands in a 2D scene, in % of its height, for clearing fog over them. */
const PERSON_HEIGHT_2D = 45;

/** Whether the overlay has anything to show, asked for or still fading. */
const overlayWanted = (weather: ShownWeather, levels?: WeatherLevels): boolean =>
  OVERLAY_TYPES.some((type) => (weather.get(type)?.intensity ?? 0) > 0 || (levels?.[type] ?? 0) > 0);

/** What the overlay draws on. */
interface OverlayElements {
  /** The fog of war's canvas. */
  fog: RefObject<HTMLCanvasElement | null>;
  /** The darkness over the scene. */
  dark: RefObject<HTMLDivElement | null>;
  /** The white wash of a lightning flash. */
  flash: RefObject<HTMLDivElement | null>;
}

/** What the overlay's loop reads each frame. */
interface OverlayLoop extends OverlayElements {
  /** The weather asked for now. */
  weather: RefObject<ShownWeather>;
  /** Where each player stands: floor points in 2.5D, scene percentages in 2D. */
  players: RefObject<ReadonlyMap<number, Point>>;
  /** Where the pointer is on screen, when it stands in for the player; null if it isn't, or hasn't moved. */
  pointer: RefObject<Point | null>;
  /** The floor a 2.5D scene is fitted to; undefined in a 2D scene. */
  floor: FloorView | undefined;
  /** Whether flashing is kept gentle. */
  safe: boolean;
  /** Person-scale sizes in floor units. */
  scale: FloorScale;
}

/** The lightning's timing: when the current flash began, and when the next one is due. */
interface Lightning {
  /** When the current (or last) flash began. */
  began: number;
  /** When the next flash is due. */
  next: number;
}

/** Where the players are, as the fog's view takes points: those the game follows, else the pointer. */
const playersOf = (loop: OverlayLoop, rect: DOMRect): Point[] => {
  const players = [...loop.players.current.values()];
  const pointer = loop.pointer.current;
  if (players.length > 0 || !pointer || rect.width === 0) return players;
  const at = { x: (pointer.x - rect.left) / rect.width, y: (pointer.y - rect.top) / rect.height };
  return [loop.floor ? viewportToFloor(loop.floor, at) : { x: at.x * 100, y: at.y * 100 }];
};

/** How bright lightning makes the scene now, from 0 to 1, scheduling the next flash when one is due. */
const lightningAt = (lightning: Lightning, level: number, safe: boolean, now: number): number => {
  if (level <= 0) {
    lightning.next = Math.max(lightning.next, now);
    return flashAt(now - lightning.began, flashStyle(safe));
  }
  if (now >= lightning.next) {
    lightning.began = now;
    lightning.next = now + nextFlashMs(level, safe, Math.random);
  }
  return flashAt(now - lightning.began, flashStyle(safe)) * Math.min(1, level * 2);
};

/** Sets the darkness, lessened by any lightning, and the lightning's wash. */
const light = ({ dark, flash: wash, safe }: OverlayLoop, levels: WeatherLevels, flash: number) => {
  if (dark.current) dark.current.style.opacity = String(darkness(levels.dark, safe) * (1 - flash));
  if (wash.current) wash.current.style.opacity = String(flash * flashStyle(safe).peak);
};

/** Draws the fog of war, sizing its canvas to the scene first. */
const fogFrame = (loop: OverlayLoop, level: number, time: number) => {
  const { fog, floor, scale } = loop;
  const canvas = fog.current;
  const parent = canvas?.parentElement;
  const context = canvas?.getContext("2d");
  if (!canvas || !parent || !context) return;
  const size = { width: parent.clientWidth, height: parent.clientHeight };
  if (canvas.width !== size.width || canvas.height !== size.height) {
    [canvas.width, canvas.height] = [size.width, size.height];
  }
  drawFog(context, {
    level,
    view: floor ? view25D(floor, size, { left: 0, right: 100, back: 0, front: 100 }) : view2D(size),
    is25D: floor !== undefined,
    players: playersOf(loop, parent.getBoundingClientRect()),
    personHeight: floor ? scale.person : PERSON_HEIGHT_2D,
    time,
  });
};

/** Runs the overlay each animation frame while `running`, and calls `onFinished` once it has faded away. */
const useOverlayLoop = (running: boolean, loop: OverlayLoop, onFinished: () => void) => {
  const { weather, players, pointer, fog, dark, flash, floor, safe, scale } = loop;
  useEffect(() => {
    if (!running) return;
    const levels = noLevels();
    const lightning: Lightning = { began: -Infinity, next: 0 };
    const started = performance.now();
    let last = started;
    let frame = 0;
    const tick = (now: number) => {
      easeLevels(levels, weather.current, frameStep(now, last));
      last = now;
      const bright = lightningAt(lightning, levels.stormy, safe, now);
      const current = { weather, players, pointer, fog, dark, flash, floor, safe, scale };
      light(current, levels, bright);
      fogFrame(current, levels.fog, now - started);
      if (!overlayWanted(weather.current, levels) && bright <= 0) onFinished();
      else frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running, weather, players, pointer, fog, dark, flash, floor, safe, scale, onFinished]);
};

/** Follows the pointer while it stands in for the player. */
const usePointer = (follow: boolean): RefObject<Point | null> => {
  const pointer = useRef<Point | null>(null);
  useEffect(() => {
    pointer.current = null;
    if (!follow) return;
    const move = ({ clientX, clientY }: PointerEvent) => {
      pointer.current = { x: clientX, y: clientY };
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, [follow]);
  return pointer;
};

/** Props for {@link WeatherOverlay}. */
interface WeatherOverlayProps {
  /** The weather the scenes shown ask for. */
  weather: ShownWeather;
  /** The floor a 2.5D scene is fitted to; undefined in a 2D scene. */
  floor: FloorView | undefined;
  /** Where each player stands, updated every frame: floor points in 2.5D, scene percentages in 2D. */
  players: RefObject<ReadonlyMap<number, Point>>;
  /** Whether the pointer is the player, so fog clears around it when no one else is followed. */
  pointerIsPlayer: boolean;
}

/**
 * Draws the weather that covers the whole scene, players included: fog of war cleared around the players, darkness,
 * and lightning, which briefly lifts the darkness and washes the scene white.
 */
export default function WeatherOverlay({ weather, floor, players, pointerIsPlayer }: WeatherOverlayProps) {
  const weatherRef = useRef(weather);
  const fog = useRef<HTMLCanvasElement>(null);
  const dark = useRef<HTMLDivElement>(null);
  const flash = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(overlayWanted(weather));
  if (overlayWanted(weather) && !shown) setShown(true);
  useEffect(() => {
    weatherRef.current = weather;
  }, [weather]);
  const [hide] = useState(() => () => setShown(false));
  const pointer = usePointer(pointerIsPlayer);
  const safe = useSafeMotion();
  const scale = useFloorScale();
  const loop = { weather: weatherRef, players, pointer, floor, safe, scale, fog, dark, flash };
  useOverlayLoop(shown, loop, hide);
  if (!shown) return null;
  return (
    <>
      <canvas ref={fog} className="weatherOverlay" aria-hidden />
      <div ref={dark} className="weatherOverlay weatherDark" aria-hidden />
      <div ref={flash} className="weatherOverlay weatherFlash" aria-hidden />
    </>
  );
}
