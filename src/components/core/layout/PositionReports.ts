import { useCallback, useContext, useEffect, useRef, type RefObject } from "react";
import { isDefined } from "../../../util/ObjectUtils";
import { viewportToFloor, type FloorView } from "../../camera/FloorGeometry";
import type { PlayerFrame } from "../../camera/PlayerMonitor";
import type { PlayerRegistry } from "../../camera/PlayerRegistry";
import { usePositionVariables, type PublishedPositions } from "../../camera/PositionPublisher";
import { PlayerRegistryContext } from "../../../providers/PlayerRegistryContext";
import type { Point } from "../../../vision/VisionTypes";
import type { FeetAt } from "./MouseFeetHook";
import { attachToFeet, attachToPlayers, type AttachedPlayer } from "../scene/PlayerAttachments";

/** Each camera player's position, by their number; players with no number or position have none. */
const numberedPositions = (players: PlayerFrame[], registry: PlayerRegistry): Map<number, Point> =>
  new Map(
    players.flatMap(({ id, position }) => {
      const number = registry.numberOf(id);
      return isDefined(number) && position !== null ? [[number, position] as const] : [];
    }),
  );

/** Each camera player with a number, as their attachments need them. */
const attachedPlayers = (players: PlayerFrame[], registry: PlayerRegistry): AttachedPlayer[] =>
  players.flatMap(({ id, mask, width, height, position }) => {
    const number = registry.numberOf(id);
    return isDefined(number) ? [{ number, mask, width, height, position }] : [];
  });

/** What {@link usePositionReports} gives back. */
interface PositionReports {
  /** Hands a camera frame's people on, and publishes their positions. */
  onCameraPlayers: (players: PlayerFrame[], timestamp: number) => void;
  /** Publishes the mouse feet's position as player 1's. */
  onFeet: (feet: FeetAt | null) => void;
  /** Publishes that no one stands anywhere. */
  clear: () => void;
  /** The latest positions, every frame, for the weather to clear fog around. */
  latest: RefObject<ReadonlyMap<number, Point>>;
  /** The camera's latest players, with their silhouettes, for what they obscure. */
  camera: RefObject<readonly AttachedPlayer[]>;
}

/**
 * Publishes players' positions to rules and templates: the camera's players from each frame, or the mouse as
 * player 1's feet, in floor coordinates in a 2.5D scene and % of the viewport in a 2D one.
 * @returns the camera frame handler, which also publishes, and the feet's position handler
 */
export function usePositionReports(
  viewportRef: RefObject<HTMLElement | null>,
  {
    handlePlayers,
    floor,
    publish,
  }: {
    /** Hands each camera frame's people to the interactions. */
    handlePlayers: (players: PlayerFrame[], timestamp: number) => void;
    /** The floor a 2.5D scene is fitted to; undefined in a 2D scene. */
    floor: FloorView | undefined;
    /** Where positions go for rules and templates. */
    publish: ((positions: PublishedPositions) => void) | undefined;
  },
): PositionReports {
  const publishPositions = usePositionVariables(publish);
  // The latest positions, every frame, for the weather to clear fog around
  const latest = useRef<ReadonlyMap<number, Point>>(new Map());
  const camera = useRef<readonly AttachedPlayer[]>([]);
  const report = useCallback(
    (positions: Map<number, Point>) => {
      latest.current = positions;
      publishPositions(positions);
    },
    [publishPositions],
  );
  const registry = useContext(PlayerRegistryContext);
  const floorRef = useRef(floor);
  useEffect(() => {
    floorRef.current = floor;
  }, [floor]);

  const onCameraPlayers = useCallback(
    (players: PlayerFrame[], timestamp: number) => {
      handlePlayers(players, timestamp);
      report(numberedPositions(players, registry));
      camera.current = attachedPlayers(players, registry);
      const viewport = viewportRef.current;
      if (viewport) attachToPlayers(viewport, camera.current);
    },
    [handlePlayers, report, registry, viewportRef],
  );
  const onFeet = useCallback(
    (feet: FeetAt | null) => {
      // A jump's position stays held at its take-off until it lands
      if (feet?.airborne === true) return;
      const rect = viewportRef.current?.getBoundingClientRect();
      if (feet === null || !rect || rect.width === 0 || rect.height === 0) return report(new Map());
      const { point } = feet;
      const at = { x: (point.x - rect.left) / rect.width, y: (point.y - rect.top) / rect.height };
      const view = floorRef.current;
      const position = view ? viewportToFloor(view, at) : { x: 100 * at.x, y: 100 * at.y };
      report(new Map([[1, position]]));
      if (viewportRef.current) attachToFeet(viewportRef.current, position);
    },
    [viewportRef, report],
  );
  return { onCameraPlayers, onFeet, clear: useCallback(() => report(new Map()), [report]), latest, camera };
}
