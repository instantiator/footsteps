import { useMediaQuery } from "@uidotdev/usehooks";
import {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Dispatch,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from "react";
import { isDefined } from "../../../util/ObjectUtils";
import useAppConfig from "../../../providers/AppConfigHook";
import type { GameSceneMode } from "../../../entities/data/scenes/GameSceneData";
import { loadCameraChoice } from "../../camera/CameraChoice";
import { calibrationOrDefault, cameraKeyOf } from "../../camera/FloorCalibration";
import {
  ASSUMED_IMAGE_ASPECT,
  cropAspect,
  cropPlacement,
  DEFAULT_CORNERS,
  floorCrop,
  sceneBox,
  sceneBoxOf,
  viewportToFloor,
  type Corners,
  type FloorView,
} from "../../camera/FloorGeometry";
import { DEPTH_STACK_CLASS, SCENE_25D_CLASS, UNSORTED_PLAYER_Z_INDEX } from "../../camera/PlayerPosition";
import type { PlayerFrame } from "../../camera/PlayerMonitor";
import {
  cameraModeOf,
  type ResolvedAvatarMode,
  type ResolvedCameraMode,
  type ResolvedFeet,
} from "../logic/AvatarModeUtils";
import "./GameLayersLayout.css";
import {
  CharacterCameraLayerWrapper,
  CharacterCanvasLayerWrapper,
  DebugLayerWrapper,
  GameLayerWrapper,
  HudLayerWrapper,
} from "./GameLayerWrappers";
import { usePlayerInteractions, type CameraRuleEvent, type CameraRuleTarget } from "./PlayerInteractionHook";
import { footprintAt, footprintPoints, useMouseFeet, type FeetAt, type FootprintOf } from "./MouseFeetHook";
import MouseFeetAvatar, { type DrawFeet } from "./MouseFeetAvatar";
import { useFloorPlacement, useUnreachableWarnings } from "./FloorPlacement";
import { usePositionVariables, type PublishedPositions } from "../../camera/PositionPublisher";
import { PlayerRegistryContext } from "../../../providers/PlayerRegistryContext";
import type { PlayerRegistry } from "../../camera/PlayerRegistry";
import type { Point } from "../../../vision/VisionTypes";
import LoadingBar from "./LoadingBar";
import { useSafeMotion } from "../Photosensitivity";
import { DEFAULT_TRANSITION, safeTransition } from "./SceneTransitions";
import type { GameTransitionData } from "../../../entities/data/scenes/GameTransitionData";
import useSceneTransition, { type SceneTransition, type ViewportTarget } from "./useSceneTransition";
import QrLayer from "./QrLayer";
import { useQrScanning, useTypedCodes, type SceneQr } from "./QrScanning";
import type { ResolvedQr } from "../logic/QrSettings";
import WeatherLayer from "../weather/WeatherLayer";
import WeatherOverlay from "../weather/WeatherOverlay";
import type { ShownWeather } from "../weather/WeatherLayers";

/** Props for {@link GameLayersLayout}. */
interface GameLayersLayoutProps {
  /** The nodes to show in each scene layer. */
  gameLayers?: GameLayers;
  /** Identifies the scene these layers belong to, so a cut to another scene can fade. */
  sceneKey?: string;
  /** How the game moves to these scenes; a white fade if not given. */
  transition?: GameTransitionData;
  /** Whether the scene's required resources are in, and how far their download has got; ready if not given. */
  loading?: { ready: boolean; progress: number | undefined };
  /** The game's avatar settings, already resolved for the scenes currently shown. */
  avatar: ResolvedAvatarMode;
  /** How the scenes currently shown are laid out; `2D` if not given. */
  sceneMode?: GameSceneMode;
  /** Shows the debug overlay and the camera's colour key. */
  debug?: boolean;
  /** Switches the debug aids on or off, from the HUD. */
  onToggleDebug?: () => void;
  /** The rules the camera can fire, for the scenes shown now. */
  cameraRules?: CameraRuleTarget[];
  /** Called when a player interacts with an element a camera rule watches. */
  onPlayerInteraction?: (event: CameraRuleEvent) => void;
  /** Gives rules and templates every player's position; keep it stable. */
  onPlayerPositions?: (positions: PublishedPositions) => void;
  /** How the scenes shown read QR codes, and where the codes go; none are read if not given. */
  qr?: QrLayoutSettings;
  /** The weather the scenes shown ask for; none if not given. */
  weather?: ShownWeather;
}

/** How the scenes shown read QR codes, and what is given the codes after each scan. */
export interface QrLayoutSettings extends ResolvedQr {
  /** Given the codes after each scan, oldest first, and none as reading stops. */
  onCodes: (codes: SceneQr[], now: number) => void;
  /** Player 1's published position, where a typed code goes in a camera scene. */
  playerAt?: () => Point | undefined;
}

/** Reads nothing. */
const NO_QR_SCANNING: QrLayoutSettings = {
  scanning: false,
  outlineStyle: undefined,
  holdMs: 0,
  autoSubmit: [],
  onCodes: () => undefined,
};

/** The nodes for the background and foreground of the overview, the stage, and its challenges. */
export interface GameLayers {
  /** The overview scene, when no stage is open, or behind a stage that shows it. */
  overview?: {
    /** The background half of the scene. */
    backgroundLayerNodes: ReactNode[] | undefined;
    /** The foreground half; only the challenges' foreground sits above the camera character. */
    foregroundLayerNodes: ReactNode[] | undefined;
  };
  /** The open stage's shared scene. */
  stage?: {
    /** The background half of the scene. */
    backgroundLayerNodes: ReactNode[] | undefined;
    /** The foreground half; only the challenges' foreground sits above the camera character. */
    foregroundLayerNodes: ReactNode[] | undefined;
  };
  /** The active challenges' scenes, one node per challenge. */
  challenges?: {
    /** The background half of the scene. */
    backgroundLayerNodes: ReactNode[] | undefined;
    /** The foreground half; only the challenges' foreground sits above the camera character. */
    foregroundLayerNodes: ReactNode[] | undefined;
  };
}

/** The given element's width-to-height ratio, if it has a size. */
const aspectRatioOf = (element: Element | null | undefined): number | undefined => {
  const rect = element?.getBoundingClientRect();
  return rect && rect.width > 0 && rect.height > 0 ? rect.width / rect.height : undefined;
};

/**
 * The shape the viewport takes: a 2.5D scene fills the screen, with its scene box inside; a 2D scene's is the camera's,
 * or the container's without one.
 */
const viewportShapeOf = (
  sceneMode: GameSceneMode,
  camera: ResolvedCameraMode,
  cameraAspectRatio: number | undefined,
): ViewportTarget => (sceneMode === "2D" && camera.enabled ? cameraAspectRatio : "fill");

/** Props for the groups of scene layers. */
interface SceneLayersProps {
  layers: GameLayers;
}

/** The overview, stage, and challenge background layers, which sit beneath the camera character. */
function LowerSceneLayers({ layers: { overview, stage, challenges } }: SceneLayersProps) {
  return (
    <>
      <GameLayerWrapper zIndex={1} nodes={[overview?.backgroundLayerNodes]} layer="overview" layerHint="background" />
      <GameLayerWrapper zIndex={2} nodes={[overview?.foregroundLayerNodes]} layer="overview" layerHint="foreground" />
      <GameLayerWrapper zIndex={3} nodes={[stage?.backgroundLayerNodes]} layer="stage" layerHint="background" />
      <GameLayerWrapper zIndex={4} nodes={[stage?.foregroundLayerNodes]} layer="stage" layerHint="foreground" />
      <GameLayerWrapper zIndex={5} nodes={challenges?.backgroundLayerNodes} layer="challenges" layerHint="background" />
    </>
  );
}

/** The webcam's video and stream, forgotten when no camera remains mounted so re-enabling starts fresh. */
function useCameraMedia(cameraEnabled: boolean) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [characterStream, setCharacterStream] = useState<MediaStream | undefined>(undefined);

  // The camera stops its stream's tracks when it unmounts, so keep no reference to them
  // (see the React note on adjusting state when a prop changes)
  const [wasCameraEnabled, setWasCameraEnabled] = useState(cameraEnabled);
  if (wasCameraEnabled !== cameraEnabled) {
    setWasCameraEnabled(cameraEnabled);
    if (!cameraEnabled) {
      setVideo(null);
      setCharacterStream(undefined);
    }
  }

  return { video, setVideo, characterStream, setCharacterStream };
}

/** Props for the scene wrapper and the layers it fades together. */
interface SceneProps {
  /** The scene layers to show, and whether they are mid-change. */
  scene: SceneTransition<GameLayers>;
  /** The camera whose video must be mounted, including one waiting to become visible. */
  cameraToMount: ResolvedCameraMode | undefined;
  /** Whether the camera preview should be visible. */
  showPreview: boolean;
  /** Whether the layers can line up with a camera that has reported its shape. */
  show: boolean;
  /** Whether the camera's picture is flipped like a mirror. */
  mirror: boolean;
  /** Shows the debug overlay and the camera's colour key. */
  debug?: boolean;
  /** The webcam's video and stream, and what to do when the camera can't start. */
  media: ReturnType<typeof useCameraMedia> & { onCameraError: () => void };
  /** The video's shape, once the camera reports it. */
  aspectRatio: number | undefined;
  /** The people the camera last found, for the debug overlay. */
  debugPlayers: PlayerFrame[];
  /** The character canvas's element, for camera interactions. */
  canvasRef: RefObject<HTMLCanvasElement | null>;
  /** Handles camera frames and turns body parts into interactions. */
  handlePlayers: (players: PlayerFrame[], timestamp: number) => void;
  /** Receives the video's shape from the camera. */
  setAspectRatio: Dispatch<SetStateAction<number | undefined>>;
  /** The floor a 2.5D scene is fitted to; undefined in a 2D scene. */
  floor: FloorView | undefined;
  /** The weather the scenes shown ask for. */
  weather: ShownWeather;
  /** Where each player stands, every frame: floor points in 2.5D, scene percentages in 2D. */
  playersAt: RefObject<ReadonlyMap<number, Point>>;
  /** In `mouse-feet` mode, how the pointer's feet look, and where the avatar puts its draw function. */
  feet: { look: ResolvedFeet; drawRef: RefObject<DrawFeet | null> } | undefined;
  /** How the scenes shown read QR codes, and where the codes go. */
  qr: QrLayoutSettings;
}

/** The given element's width-to-height ratio, kept up to date as it resizes. */
const useAspectRatioOf = (ref: RefObject<HTMLElement | null>): number | undefined => {
  const [aspect, setAspect] = useState<number>();
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setAspect(aspectRatioOf(element));
    measure();
    // ponytail: jsdom has no ResizeObserver; tests measure once
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return aspect;
};

/** What a 2.5D scene's floor is fitted between: the screen, and the camera image's shape. */
interface FloorShapes {
  /** The viewport, which fills the screen in a 2.5D scene. */
  screen: RefObject<HTMLElement | null>;
  /** The camera image's, once the camera reports it. */
  camera: number | undefined;
}

/**
 * The shown scene's floor: the calibrated one with a camera, else the default one; none in a 2D scene. Its crop fills
 * the scene box, which takes the crop's shape within the screen.
 */
const useShownFloor = (
  scene: SceneTransition<GameLayers>,
  { corners: calibrated, mirror }: { corners: Corners; mirror: boolean },
  shapes: FloorShapes,
) => {
  const is25D = scene.sceneMode === "2.5D";
  const corners = scene.camera.enabled ? calibrated : DEFAULT_CORNERS;
  const imageAspect = (scene.camera.enabled ? shapes.camera : undefined) ?? ASSUMED_IMAGE_ASPECT;
  const screen = useAspectRatioOf(shapes.screen);
  return useMemo((): FloorView | undefined => {
    if (!is25D) return undefined;
    const crop = floorCrop(corners);
    const box = isDefined(screen) ? sceneBox(screen, cropAspect(crop, imageAspect)) : undefined;
    return { corners, crop: cropPlacement(crop, mirror, box), mirrored: mirror };
  }, [is25D, corners, mirror, screen, imageAspect]);
};

/** The players and the challenge foreground, in one stacking context so they can be sorted among each other by depth. */
function DepthStack({
  scene,
  media,
  aspectRatio,
  canvasRef,
  handlePlayers,
  mirror,
  debug,
  floor,
  feet,
  weather,
}: Pick<
  SceneProps,
  "scene" | "media" | "aspectRatio" | "canvasRef" | "handlePlayers" | "mirror" | "debug" | "floor" | "feet" | "weather"
>) {
  return (
    <div className={DEPTH_STACK_CLASS}>
      <WeatherLayer weather={weather} floor={floor} />
      {feet && <MouseFeetAvatar look={feet.look} floor={floor} drawRef={feet.drawRef} />}
      {scene.camera.enabled && (
        <CharacterCanvasLayerWrapper
          zIndex={UNSORTED_PLAYER_Z_INDEX}
          video={media.video}
          characterStream={media.characterStream}
          aspectRatio={aspectRatio}
          canvasRef={canvasRef}
          onPlayersChange={handlePlayers}
          mirror={mirror}
          debug={debug}
          corners={floor?.corners}
          crop={floor?.crop}
        />
      )}
      <GameLayerWrapper
        nodes={scene.layers.challenges?.foregroundLayerNodes}
        layer="challenges"
        layerHint="foreground"
      />
    </div>
  );
}

/**
 * The weather over the whole scene, once the scene shows; the pointer stands in for the player when neither the
 * camera nor feet do.
 */
function SceneWeather({
  shown,
  scene,
  weather,
  floor,
  feet,
  playersAt,
}: Pick<SceneProps, "scene" | "weather" | "floor" | "feet" | "playersAt"> & { shown: boolean }) {
  if (!shown) return null;
  return (
    <WeatherOverlay
      weather={weather}
      floor={floor}
      players={playersAt}
      pointerIsPlayer={!scene.camera.enabled && !feet}
    />
  );
}

/** The scene and camera layers, grouped so a scene change can fade them together. */
function Scene(props: SceneProps) {
  const { scene, cameraToMount, showPreview, show, media, debugPlayers, setAspectRatio, qr, playersAt, ...depth } =
    props;
  const { mirror, debug } = depth;
  const typed = useTypedCodes(qr, scene.camera.enabled, depth.floor);
  const codes = useQrScanning(media.video, {
    ...qr,
    camera: scene.camera.enabled,
    simulated: typed.simulated,
    floor: depth.floor,
    mirrored: mirror,
  });
  const aids = { mirror, debug };
  return (
    <div
      className="gameScene"
      style={{ opacity: scene.opacity, pointerEvents: scene.transitioning ? "none" : undefined }}
      inert={scene.transitioning}
      aria-busy={scene.transitioning}
    >
      {show && <LowerSceneLayers layers={scene.layers} />}
      {show && <DepthStack scene={scene} media={media} {...depth} />}
      <SceneWeather shown={show} scene={scene} playersAt={playersAt} {...depth} />
      <QrLayer shown={show} codesRef={codes} {...depth} {...qr} {...typed} />
      {cameraToMount && (
        <CharacterCameraLayerWrapper
          zIndex={7}
          video={media.video}
          setVideo={media.setVideo}
          characterStream={media.characterStream}
          setCharacterStream={media.setCharacterStream}
          setAspectRatio={setAspectRatio}
          onCameraError={media.onCameraError}
          showPreview={showPreview}
          {...aids}
        />
      )}
      {show && debug && (
        <DebugLayerWrapper
          zIndex={9}
          players={scene.camera.enabled ? debugPlayers : undefined}
          corners={depth.floor?.corners}
          crop={depth.floor?.crop}
          mirror={mirror}
        />
      )}
    </div>
  );
}

/**
 * Hands each camera frame's people to the interactions, and to the debug overlay while it shows. Reporting them
 * otherwise would re-render the game every frame.
 */
function useDebugPlayers(handlePlayers: SceneProps["handlePlayers"], debug: boolean | undefined) {
  const [debugPlayers, setDebugPlayers] = useState<PlayerFrame[]>([]);
  const onPlayers = useCallback(
    (players: PlayerFrame[], timestamp: number) => {
      handlePlayers(players, timestamp);
      if (debug === true) setDebugPlayers(players);
    },
    [handlePlayers, debug],
  );
  return { debugPlayers, onPlayers };
}

/** Each camera player's position, by their number; players with no number or position have none. */
const numberedPositions = (players: PlayerFrame[], registry: PlayerRegistry): Map<number, Point> =>
  new Map(
    players.flatMap(({ id, position }) => {
      const number = registry.numberOf(id);
      return isDefined(number) && position !== null ? [[number, position] as const] : [];
    }),
  );

/**
 * Publishes players' positions to rules and templates: the camera's players from each frame, or the mouse as
 * player 1's feet, in floor coordinates in a 2.5D scene and % of the viewport in a 2D one.
 * @returns the camera frame handler, which also publishes, and the feet's position handler
 */
function usePositionReports(
  viewportRef: RefObject<HTMLElement | null>,
  {
    handlePlayers,
    floor,
    publish,
  }: Pick<SceneProps, "handlePlayers" | "floor"> & {
    publish: GameLayersLayoutProps["onPlayerPositions"];
  },
) {
  const publishPositions = usePositionVariables(publish);
  // The latest positions, every frame, for the weather to clear fog around
  const latest = useRef<ReadonlyMap<number, Point>>(new Map());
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
    },
    [handlePlayers, report, registry],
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
      report(new Map([[1, view ? viewportToFloor(view, at) : { x: 100 * at.x, y: 100 * at.y }]]));
    },
    [viewportRef, report],
  );
  return { onCameraPlayers, onFeet, clear: useCallback(() => report(new Map()), [report]), latest };
}

/** What players do and where they are, for {@link usePlayerInput}. */
interface PlayerInputProps extends Pick<SceneProps, "scene" | "mirror" | "floor" | "debug"> {
  /** How the pointer's feet look, when the mouse is player 1's feet; undefined otherwise. */
  feet: ResolvedFeet | undefined;
  /** The rules players can fire, and where their positions go. */
  rules: Pick<GameLayersLayoutProps, "cameraRules" | "onPlayerInteraction" | "onPlayerPositions">;
}

/**
 * Turns what players do into interactions, and where they are into positions for rules and templates: the camera's
 * players, or the mouse as player 1's feet. While debugging, it also warns of targets no player can stand on.
 * @returns the character canvas's ref, the frame handler to give it, the players for the debug overlay, and the
 * pointer's feet to draw
 */
function usePlayerInput(
  viewportRef: RefObject<HTMLElement | null>,
  props: PlayerInputProps,
): Pick<SceneProps, "canvasRef" | "debugPlayers" | "handlePlayers" | "feet" | "playersAt"> {
  const { scene, mirror, feet: look, floor, debug, rules } = props;
  const mouseFeet = isDefined(look);
  const { canvasRef, handlePlayers } = usePlayerInteractions(
    rules.cameraRules,
    rules.onPlayerInteraction,
    scene.camera.enabled && !scene.transitioning,
    { mirrored: mirror, onFloor: scene.sceneMode === "2.5D" },
  );
  const positions = usePositionReports(viewportRef, { handlePlayers, floor, publish: rules.onPlayerPositions });
  const { debugPlayers, onPlayers } = useDebugPlayers(positions.onCameraPlayers, debug);
  const drawFeetRef = useRef<DrawFeet | null>(null);
  const { onFeet: reportFeet } = positions;
  const onFeet = useCallback(
    (feet: FeetAt | null) => {
      reportFeet(feet);
      drawFeetRef.current?.(feet);
    },
    [reportFeet],
  );
  const size = look?.size;
  const footprint = useCallback<FootprintOf>(
    (point) => {
      const box = viewportRef.current?.getBoundingClientRect();
      return box && isDefined(size) ? footprintPoints(footprintAt(point, box, floor, size)) : [point];
    },
    [viewportRef, floor, size],
  );
  useMouseFeet(viewportRef, rules.cameraRules, rules.onPlayerInteraction, {
    enabled: mouseFeet,
    paused: scene.transitioning,
    onFeet,
    footprint,
  });
  // Whoever stood somewhere before has gone when the way players are followed changes
  const { clear } = positions;
  useEffect(() => clear(), [mouseFeet, scene.camera.enabled, clear]);
  useUnreachableWarnings(viewportRef, { view: floor, rules: rules.cameraRules, debug: debug === true });
  const feet = isDefined(look) ? { look, drawRef: drawFeetRef } : undefined;
  return { canvasRef, debugPlayers, handlePlayers: onPlayers, feet, playersAt: positions.latest };
}

/** The game viewport's ref, and ways to measure it and its container. */
function useViewportMeasurements() {
  const viewportRef = useRef<HTMLDivElement>(null);
  const measureViewport = useCallback(() => aspectRatioOf(viewportRef.current), []);
  const measureContainer = useCallback(() => aspectRatioOf(viewportRef.current?.parentElement), []);
  return { viewportRef, measureViewport, measureContainer };
}

/**
 * The avatar mode to use: as requested, until the camera fails to start, or throughout when the player chose to play
 * without it (`noCamera`). A camera that can't start would hold the scene waiting for its shape, so the game plays on
 * without it, in the fallback mode (or by mouse).
 */
function useCameraFallback(requested: ResolvedAvatarMode) {
  const { noCamera } = useAppConfig();
  const [failed, setFailed] = useState(false);
  const onCameraError = useCallback(() => setFailed(true), []);
  const off = failed || noCamera;
  const mode = off && requested.mode === "camera" ? (requested.fallback ?? "mouse") : requested.mode;
  const camera = useMemo(() => cameraModeOf({ mode, preview: requested.preview }), [mode, requested.preview]);
  return { mouseFeet: mode === "mouse-feet", camera, onCameraError };
}

/**
 * Which camera layers to draw: the camera to mount (the latest one mounts early when it turns on, so it can report
 * the shape the viewport will take), whether its preview shows, and whether the scene layers can show (with a camera,
 * only once it reports its shape, so they line up with the video).
 */
const cameraLayersOf = (
  camera: ResolvedCameraMode,
  scene: SceneTransition<GameLayers>,
  cameraAspectRatio: number | undefined,
): Pick<SceneProps, "cameraToMount" | "showPreview" | "show"> => ({
  cameraToMount: camera.enabled ? camera : scene.camera.enabled ? scene.camera : undefined,
  showPreview: scene.camera.enabled && scene.camera.preview,
  show: !scene.camera.enabled || isDefined(cameraAspectRatio),
});

/** The viewport's classes: reshaping while it changes shape, and marked as showing a 2.5D scene. */
const viewportClasses = (scene: SceneTransition<GameLayers>, floor: FloorView | undefined): string =>
  ["gameViewport", scene.reshaping && "gameViewportReshaping", floor && SCENE_25D_CLASS].filter(Boolean).join(" ");

/** Where a 2.5D scene's box sits in the viewport, for the template bodies to take. */
const sceneBoxStyle = (floor: FloorView | undefined): Record<string, string> => {
  if (!floor) return {};
  const { left, top, right, bottom } = sceneBoxOf(floor);
  const percent = (fraction: number) => `${(fraction * 100).toFixed(3)}%`;
  return {
    "--scene-left": percent(left),
    "--scene-top": percent(top),
    "--scene-width": percent(right - left),
    "--scene-height": percent(bottom - top),
  };
};

/** The viewport's target shape, the shape a reshape starts from while one is running, and a 2.5D scene's box. */
const viewportStyle = (scene: SceneTransition<GameLayers>, floor: FloorView | undefined): CSSProperties => {
  const style: CSSProperties & { "--reshape-from"?: string; "--reshape-to"?: string } = {
    aspectRatio: scene.viewport.ratio,
    ...sceneBoxStyle(floor),
  };
  if (scene.reshaping && isDefined(scene.viewport.from) && isDefined(scene.viewport.ratio)) {
    style["--reshape-from"] = `${scene.viewport.from} / 1`;
    style["--reshape-to"] = `${scene.viewport.ratio} / 1`;
  }
  return style;
};

/**
 * The chosen camera's mirror setting and floor, as the landing page left them, or the default floor if asked. Read
 * once: changing them means going back to the landing page.
 */
const loadCameraSetup = (defaultFloor: boolean) => {
  const choice = loadCameraChoice();
  return { mirror: choice.mirror, corners: defaultFloor ? DEFAULT_CORNERS : calibrationOrDefault(cameraKeyOf(choice)) };
};

/** The camera setup, read as the layout mounts. */
const useCameraSetup = () => {
  const { defaultFloor } = useAppConfig();
  return useState(() => loadCameraSetup(defaultFloor))[0];
};

/**
 * What a scene change waits for, and how it plays: a white fade unless the scenes say otherwise, and at once for
 * players who prefer reduced motion.
 */
const useChangeOptions = (loading: GameLayersLayoutProps["loading"], transition: GameTransitionData | undefined) => {
  const safeMotion = useSafeMotion();
  const resolved = { ...DEFAULT_TRANSITION, ...transition };
  return {
    ready: loading?.ready ?? true,
    transition: safeMotion ? safeTransition(resolved) : resolved,
    reducedMotion: useMediaQuery("(prefers-reduced-motion: reduce)"),
  };
};

/** No weather. */
const NO_WEATHER: ShownWeather = new Map();

/** The QR and weather settings the scene takes, with none of either if not given. */
const sceneSettingsOf = ({ qr, weather }: Pick<GameLayersLayoutProps, "qr" | "weather">) => ({
  qr: qr ?? NO_QR_SCANNING,
  weather: weather ?? NO_WEATHER,
});

/** Stacks the game's scene layers, the optional camera character, debug overlay, and HUD, and runs mouse-feet input. */
export default function GameLayersLayout({
  gameLayers = {},
  sceneKey = "default",
  loading,
  transition,
  avatar: requestedAvatar,
  sceneMode = "2D",
  debug,
  onToggleDebug,
  ...rules
}: GameLayersLayoutProps) {
  const [cameraAspectRatio, setCameraAspectRatio] = useState<number>();
  const { mirror, corners } = useCameraSetup();
  const measured = useViewportMeasurements();
  const { viewportRef } = measured;
  const { mouseFeet, camera, onCameraError } = useCameraFallback(requestedAvatar);
  const scene = useSceneTransition({
    layers: gameLayers,
    sceneKey,
    camera,
    sceneMode,
    shape: viewportShapeOf(sceneMode, camera, cameraAspectRatio),
    ...useChangeOptions(loading, transition),
    ...measured,
  });
  // Keep the media until the shown camera goes too, so a camera-off reshape keeps its preview alive
  const media = useCameraMedia(camera.enabled || scene.camera.enabled);
  const floor = useShownFloor(scene, { corners, mirror }, { screen: viewportRef, camera: cameraAspectRatio });
  const input = usePlayerInput(viewportRef, {
    scene,
    mirror,
    feet: mouseFeet ? requestedAvatar.feet : undefined,
    floor,
    debug,
    rules,
  });
  useFloorPlacement(viewportRef, floor);

  return (
    <div
      ref={viewportRef}
      id="game-viewport"
      className={viewportClasses(scene, floor)}
      style={viewportStyle(scene, floor)}
    >
      <Scene
        scene={scene}
        {...cameraLayersOf(camera, scene, cameraAspectRatio)}
        mirror={mirror}
        debug={debug}
        {...sceneSettingsOf(rules)}
        media={{ ...media, onCameraError }}
        aspectRatio={cameraAspectRatio}
        setAspectRatio={setCameraAspectRatio}
        floor={floor}
        {...input}
      />
      {scene.loading && <LoadingBar progress={loading?.progress} />}
      <HudLayerWrapper zIndex={10} debug={debug} onToggleDebug={onToggleDebug} />
    </div>
  );
}
