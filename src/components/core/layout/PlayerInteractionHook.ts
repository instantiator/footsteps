import { useCallback, useContext, useEffect, useRef, type RefObject } from "react";
import type { SceneScope } from "../../../entities/state/GameState";
import useAppConfig from "../../../providers/AppConfigHook";
import { PlayerRegistryContext } from "../../../providers/PlayerRegistryContext";
import type { PlayerRegistry } from "../../camera/PlayerRegistry";
import {
  EMPTY_MASK_RECT,
  maskPointForScreenPoint,
  maskRectForElement,
  screenPointForMaskPoint,
} from "../../camera/FloorGeometry";
import { jumpSettingsOf } from "../../camera/JumpDetector";
import {
  PlayerMonitor,
  type CameraInteraction,
  type MonitorTarget,
  type PlayerFrame,
  type PlayerMonitorEvent,
} from "../../camera/PlayerMonitor";
import { centreOnScreen } from "../effects/EffectTargets";
import { floorRegionOf, isInRegion } from "./FloorPlacement";
import { SCENE_BOX_SELECTOR } from "../../camera/PlayerPosition";
import type { FloorArea } from "../../camera/FloorSurfaces";
import { sceneRoots } from "../logic/TemplateUtils";
import { FLOOR_AREA_ATTRIBUTE } from "./FloorSurfaceClasses";
import { drawHandMarkers, pressButton, pressTargets } from "./CameraPress";

/** A rule the camera can fire: which scene it belongs to, and the elements and interactions it watches. */
export interface CameraRuleTarget {
  /** The scene the rule belongs to. */
  scope: SceneScope;
  /** Which run of the scene this is. */
  run: number;
  /** The rule's position in the scene's rules. */
  ruleIndex: number;
  /** CSS selector for the elements, run inside the scene's templates every frame; none for a jump anywhere. */
  selector: string | undefined;
  /** The camera interactions that fire the rule. */
  interactions: CameraInteraction[];
  /** The fraction of the body part that must be inside the element (0–1). */
  threshold: number;
  /** Whether the element counts even where something else covers it. */
  includeCovered: boolean;
  /** How long, in milliseconds, a body part must stay over the element before it enters. */
  holdMs: number;
  /** For being near: how close counts, as a % of the scene's width. */
  within?: number;
}

/** A camera interaction with an element a rule watches. */
export interface CameraRuleEvent {
  /** The scene the rule belongs to. */
  scope: SceneScope;
  /** The rule's position in the scene's rules. */
  ruleIndex: number;
  /** The element the player interacted with; null for a jump anywhere. */
  element: Element | null;
  /** What the player did. */
  interaction: CameraInteraction;
  /** The number of the player who did it. */
  player: number;
}

/** Generated keys for elements without an `id`, dropped with the element. */
const generatedKeys = new WeakMap<Element, string>();
let nextGeneratedKey = 0;

/**
 * A key for an element that stays the same while the element does, so the monitors remember interactions with it
 * between frames: its `id`, or a generated key. (An element without an `id` that a re-render replaces gets a new
 * key, and so counts as new.)
 */
export const elementKey = (element: Element): string => {
  if (element.id) return `id:${element.id}`;
  let key = generatedKeys.get(element);
  if (key === undefined) generatedKeys.set(element, (key = `el:${nextGeneratedKey++}`));
  return key;
};

/** This frame's targets, by key, and which rule and element each key stands for. */
interface FrameTargets {
  /** What the monitors check, by key. */
  targets: Record<string, MonitorTarget>;
  /** The rule and element behind each key. */
  sources: Map<string, Omit<CameraRuleEvent, "interaction" | "player">>;
  /** The part of the floor a player must stand on for each floor area's or thick floor item's key; only in 2.5D. */
  regions: Map<string, FloorArea>;
  /** The buttons a camera player presses by holding a hand over them, by key. */
  presses: Map<string, Element>;
}

/** What a monitor reads as it reports: the latest sources, handler and settings. */
interface MonitorRefs {
  sourcesRef: RefObject<FrameTargets["sources"]>;
  pressesRef: RefObject<FrameTargets["presses"]>;
  callbackRef: RefObject<((event: CameraRuleEvent) => void) | undefined>;
  stableFramesRef: RefObject<number>;
  jumpRef: RefObject<ReturnType<typeof jumpSettingsOf>>;
}

/** Makes a player's monitor, which reports each interaction as the rule and element behind it, from that player. */
const monitorMaker =
  (registry: PlayerRegistry, { sourcesRef, pressesRef, callbackRef, stableFramesRef, jumpRef }: MonitorRefs) =>
  (player: PlayerFrame): PlayerMonitor => {
    // Their number is read now, as it may be free again by the time they are released
    const number = registry.numberOf(player.id) ?? 0;
    const report = (event: PlayerMonitorEvent) => {
      if (pressButton(event.key, event.interaction, pressesRef.current.get(event.key))) return;
      const source = sourcesRef.current.get(event.key);
      if (source) callbackRef.current?.({ ...source, interaction: event.interaction, player: number });
    };
    return new PlayerMonitor(report, stableFramesRef.current, jumpRef.current);
  };

/**
 * A frame with no targets, keeping the given sources and buttons, so players who have gone can report what they left.
 */
const noTargets = (sources: FrameTargets["sources"], presses: FrameTargets["presses"]): FrameTargets => ({
  targets: {},
  sources,
  regions: new Map(),
  presses,
});

/**
 * Whether an element is the topmost thing at a mask point, so a part over something covering it doesn't count. A floor
 * area is seen through whatever is drawn over it: the player stands on it, and the point need only be on its shape.
 */
const topmostTest = (canvasRect: DOMRect, mask: PlayerFrame, mirrored: boolean) => (element: Element) => {
  const seeThrough = element.closest(`[${FLOOR_AREA_ATTRIBUTE}]`) !== null;
  return (point: { x: number; y: number }) => {
    const { x, y } = screenPointForMaskPoint(point, canvasRect, mask, mirrored);
    if (seeThrough) return document.elementsFromPoint(x, y).some((hit) => element.contains(hit));
    const hit = document.elementFromPoint(x, y);
    return hit !== null && element.contains(hit);
  };
};

/**
 * The targets as one player can reach them: a floor area, or a thick floor item, is out of reach unless they stand on
 * its part of the floor (its box on screen is wider), so it counts as having nothing over it, and whatever they had
 * entered they leave.
 */
export const targetsInReach = (
  { targets, regions }: Pick<FrameTargets, "targets" | "regions">,
  position: PlayerFrame["position"],
): Record<string, MonitorTarget> => {
  if (regions.size === 0) return targets;
  const reachable = { ...targets };
  for (const [key, region] of regions) {
    if (position === null || !isInRegion(position, region)) {
      reachable[key] = { ...targets[key], rect: EMPTY_MASK_RECT, near: undefined };
    }
  }
  return reachable;
};

/**
 * How being near an element reads in mask pixels. Its centre may be off the mask, unlike its bounds. `within` is a
 * share of the scene's width: a 2.5D scene's box, or else the viewport.
 */
const nearTarget = (
  element: Element,
  within: number,
  canvas: HTMLCanvasElement,
  { mask, mirrored }: { mask: PlayerFrame; mirrored: boolean },
): MonitorTarget["near"] => {
  const canvasRect = canvas.getBoundingClientRect();
  const scene = element.closest(SCENE_BOX_SELECTOR) ?? canvas.closest(".gameViewport");
  const sceneWidth = scene?.getBoundingClientRect().width ?? canvasRect.width;
  return {
    centre: maskPointForScreenPoint(centreOnScreen(element), canvasRect, mask, mirrored),
    within: ((within / 100) * sceneWidth * mask.width) / canvasRect.width,
  };
};

/**
 * The elements the camera rules watch, found by their selectors in the scenes shown now, as mask-space targets.
 * Elements can come, go and move between frames.
 */
const frameTargets = (
  canvas: HTMLCanvasElement,
  players: PlayerFrame[],
  rules: CameraRuleTarget[],
  { mirrored, onFloor }: { mirrored: boolean; onFloor: boolean },
): FrameTargets => {
  const canvasRect = canvas.getBoundingClientRect();
  const [mask] = players;
  const topmost = topmostTest(canvasRect, mask, mirrored);
  const buttons = pressTargets(canvas, mask, { mirrored, key: elementKey, isTopmostAt: topmost });
  const result: FrameTargets = {
    targets: { ...buttons.targets },
    sources: new Map(),
    regions: new Map(),
    presses: buttons.elements,
  };
  for (const rule of rules) {
    if (rule.selector === undefined) {
      const key = `${rule.scope}#${rule.ruleIndex}#anywhere`;
      result.targets[key] = { rect: EMPTY_MASK_RECT, interactions: rule.interactions, threshold: 0, anywhere: true };
      result.sources.set(key, { scope: rule.scope, ruleIndex: rule.ruleIndex, element: null });
      continue;
    }
    const selector = rule.selector;
    for (const element of sceneRoots(rule.scope).flatMap((root) => Array.from(root.querySelectorAll(selector)))) {
      const key = `${rule.scope}#${rule.ruleIndex}#${elementKey(element)}`;
      result.targets[key] = {
        rect: maskRectForElement(element.getBoundingClientRect(), canvasRect, mask, mirrored),
        interactions: rule.interactions,
        threshold: rule.threshold,
        holdMs: rule.holdMs,
        isTopmostAt: rule.includeCovered ? undefined : topmost(element),
        ...(rule.within !== undefined && { near: nearTarget(element, rule.within, canvas, { mask, mirrored }) }),
      };
      result.sources.set(key, { scope: rule.scope, ruleIndex: rule.ruleIndex, element });
      const region = onFloor ? floorRegionOf(element) : undefined;
      if (region) result.regions.set(key, region);
    }
  }
  return result;
};

/**
 * Gives each player's frame to their monitor, making monitors for new players and releasing those of players gone.
 * A held player is only drawn: their monitor waits, keeping any jump in progress, for them to be found again.
 */
const updateMonitors = (
  monitors: Map<number, PlayerMonitor>,
  players: PlayerFrame[],
  update: (monitor: PlayerMonitor, player: PlayerFrame) => void,
  createMonitor: (player: PlayerFrame) => PlayerMonitor,
): void => {
  for (const player of players) {
    if (player.held) continue;
    let monitor = monitors.get(player.id);
    if (!monitor) monitors.set(player.id, (monitor = createMonitor(player)));
    update(monitor, player);
  }
  const seen = new Set(players.map((player) => player.id));
  for (const [playerId, monitor] of Array.from(monitors)) {
    if (seen.has(playerId)) continue;
    monitor.release(); // they have gone, so they have left whatever they were in
    monitors.delete(playerId);
  }
};

/** Rearms the monitors for a scene that has reset: whoever is already over its elements enters them again. */
function useRearmOnReset(
  cameraRules: CameraRuleTarget[] | undefined,
  monitorsRef: RefObject<Map<number, PlayerMonitor>>,
) {
  const runsRef = useRef(new Map<SceneScope, number>());
  useEffect(() => {
    const runs = new Map((cameraRules ?? []).map(({ scope, run }) => [scope, run]));
    for (const [scope, run] of runs) {
      const before = runsRef.current.get(scope);
      if (before !== undefined && before !== run) monitorsRef.current.forEach((monitor) => monitor.rearm(`${scope}#`));
    }
    runsRef.current = runs;
  }, [cameraRules, monitorsRef]);
}

/**
 * A layer over the game viewport for the hand markers, made at the first frame and removed with the hook.
 * ponytail: drawn straight into the DOM each frame, as React would re-render the layout at the camera's frame rate.
 * @returns the layer for a canvas, made if need be
 */
function useHandMarkerLayer() {
  const heldRef = useRef<{ layer?: HTMLElement }>({});
  useEffect(() => {
    const held = heldRef.current;
    return () => held.layer?.remove();
  }, []);
  return useCallback((canvas: HTMLCanvasElement): HTMLElement => {
    const held = heldRef.current;
    if (held.layer?.isConnected) return held.layer;
    const layer = Object.assign(document.createElement("div"), { className: "camera-hand-markers" });
    canvas.closest(".gameViewport")?.append(layer);
    held.layer = layer;
    return layer;
  }, []);
}

/** What {@link usePlayerInteractions} gives the layout. */
interface PlayerInteractions {
  /** The character canvas's element, for converting screen bounds into mask pixels. */
  canvasRef: RefObject<HTMLCanvasElement | null>;
  /** The stable frame handler to give the character canvas. */
  handlePlayers: (players: PlayerFrame[], timestamp: number) => void;
}

/**
 * Feeds each camera frame to one monitor per player, turning body parts into interactions with
 * the elements the camera rules watch.
 *
 * The returned frame handler never changes: the character canvas restarts segmentation whenever its
 * callbacks change, so the latest targets and event handler are read from refs instead.
 *
 * @param cameraRules the rules the camera can fire, for the scenes shown now
 * @param onPlayerInteraction called for each interaction that begins
 * @param enabled whether interactions are running; switching it off clears the monitors
 * @param scene whether the character canvas shows the mask flipped (`mirrored`, fixed for the hook's lifetime), and
 * whether a 2.5D scene shows (`onFloor`), where floor areas and thick floor items only count from on their part of
 * the floor
 * @returns the character canvas's ref, and the stable frame handler to give it
 */
export function usePlayerInteractions(
  cameraRules: CameraRuleTarget[] | undefined,
  onPlayerInteraction: ((event: CameraRuleEvent) => void) | undefined,
  enabled: boolean,
  { mirrored, onFloor = false }: { mirrored: boolean; onFloor?: boolean },
): PlayerInteractions {
  const config = useAppConfig();
  const registry = useContext(PlayerRegistryContext);
  const stableFrames = config.visionSmoothing ? config.visionStableFrames : 1;
  const stableFramesRef = useRef(stableFrames);
  const jumpRef = useRef(jumpSettingsOf(config));
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const monitorsRef = useRef(new Map<number, PlayerMonitor>());
  const rulesRef = useRef(cameraRules);
  const sourcesRef = useRef<FrameTargets["sources"]>(new Map());
  const pressesRef = useRef<FrameTargets["presses"]>(new Map());
  const markerLayer = useHandMarkerLayer();
  const callbackRef = useRef(onPlayerInteraction);
  const enabledRef = useRef(enabled);
  const onFloorRef = useRef(onFloor);

  useRearmOnReset(cameraRules, monitorsRef);

  useEffect(() => {
    rulesRef.current = cameraRules;
    callbackRef.current = onPlayerInteraction;
    onFloorRef.current = onFloor;
  }, [cameraRules, onPlayerInteraction, onFloor]);

  useEffect(() => {
    stableFramesRef.current = stableFrames;
    jumpRef.current = jumpSettingsOf(config);
  }, [stableFrames, config]);

  // Interactions pause during scene changes; fresh monitors afterwards enter whatever already holds
  useEffect(() => {
    enabledRef.current = enabled;
    if (!enabled) monitorsRef.current.clear();
  }, [enabled]);

  const handlePlayers = useCallback(
    (players: PlayerFrame[], timestamp: number) => {
      const canvas = canvasRef.current;
      const monitors = monitorsRef.current;
      // While interactions pause nothing has been left, so the monitors are dropped without releasing them
      if (!enabledRef.current || !canvas || !callbackRef.current) {
        monitors.clear();
        if (canvas) drawHandMarkers(markerLayer(canvas), canvas, [], mirrored);
        return;
      }

      const scene = { mirrored, onFloor: onFloorRef.current };
      const frame =
        players.length > 0
          ? frameTargets(canvas, players, rulesRef.current ?? [], scene)
          : noTargets(sourcesRef.current, pressesRef.current);
      sourcesRef.current = frame.sources;
      pressesRef.current = frame.presses;
      drawHandMarkers(markerLayer(canvas), canvas, players, mirrored);
      const createMonitor = monitorMaker(registry, { sourcesRef, pressesRef, callbackRef, stableFramesRef, jumpRef });
      const update = (monitor: PlayerMonitor, player: PlayerFrame) =>
        monitor.update(player, targetsInReach(frame, player.position), timestamp);
      updateMonitors(monitors, players, update, createMonitor);
    },
    [canvasRef, mirrored, registry, markerLayer],
  );

  return { canvasRef, handlePlayers };
}
