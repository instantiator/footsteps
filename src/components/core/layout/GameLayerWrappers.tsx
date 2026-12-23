import { Fragment, lazy, Suspense, useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import useAppConfig from "../../../providers/AppConfigHook";
import { isDefined } from "../../../util/ObjectUtils";
import CharacterCamera from "../../camera/CharacterCamera";
import type { Corners, CropPlacement } from "../../camera/FloorGeometry";
import FloorOverlay from "../../camera/FloorOverlay";
import type { PlayerFrame } from "../../camera/PlayerMonitor";
import HeadsUpDisplay from "../HeadsUpDisplay";
import type { LayerHint } from "../scene/GameSceneComponent";
import type { LayerNodes } from "./GameLayersLayout";
import GameChallengeGrid from "./GameChallengeGrid";
import { SCENE_BOX_CLASS } from "../../camera/PlayerPosition";
import { LAYER_ORDER } from "./LayerOrder";

/** The vision models, loaded only once a game turns the camera on, so mouse-played games never download them. */
const CharacterCanvas = lazy(() => import("../../camera/CharacterCanvas"));

/**
 * Props shared by the layer wrappers. Each wrapper uses only the subset it needs, and
 * assumes the ones it requires are provided.
 */
export interface LayerNodeProps {
  /** Stacking order of the layer; see `GameLayersLayout`. */
  zIndex?: number;
  /** Extra style for the layer's container. */
  style?: CSSProperties;
  /** The webcam video's aspect ratio, used to size the character canvas to match. */
  aspectRatio?: number;
  /** Lets the camera report the video's aspect ratio. */
  setAspectRatio?: React.Dispatch<React.SetStateAction<number | undefined>>;
  /** The webcam's video element, shared between the camera and the character canvas. */
  video?: HTMLVideoElement | null;
  /** Lets the camera share its video element. */
  setVideo?: React.Dispatch<React.SetStateAction<HTMLVideoElement | null>>;
  /** The webcam stream, shared between the camera and the character canvas. */
  characterStream?: MediaStream | undefined;
  /** Called when the camera can't start. */
  onCameraError?: () => void;
  /** Lets the camera share its stream once the player allows it. */
  setCharacterStream?: React.Dispatch<React.SetStateAction<MediaStream | undefined>>;
  /** Whether the camera preview shows; defaults to true. */
  showPreview?: boolean;
  /** The people the camera last found, for the debug overlay; none without a camera. */
  players?: PlayerFrame[];
  /** The floor a 2.5D scene shows, for the debug overlay; none in a 2D scene. */
  corners?: Corners;
  /** The character canvas's element, for converting element positions into mask positions. */
  canvasRef?: React.RefObject<HTMLCanvasElement | null>;
  /** Called every frame with the people the camera found, and when the frame was taken. */
  onPlayersChange?: (players: PlayerFrame[], timestamp: number) => void;
  /** Whether the camera's picture is flipped like a mirror. */
  mirror?: boolean;
  /** Where the camera image sits so a 2.5D scene's crop of it fills the viewport; the whole image fits it if not given. */
  crop?: CropPlacement;
  /** Whether debug aids (people tinted apart, body-part markers, the floor) are shown. */
  debug?: boolean;
  /** Switches the debug aids on or off, from the HUD. */
  onToggleDebug?: () => void;
  /** Takes a keyword typed in the HUD. */
  onKeyword?: (keyword: string) => void;
}

/** The scenes of a layer, back to front. */
const SCENES = ["overview", "stage", "challenges"] as const satisfies (keyof LayerNodes)[];

/**
 * An author layer: each scene's template for it, the overview's, then the stage's, then the challenges' side by side,
 * each in a {@link GameChallengeGrid} over the others, and any of the engine's own content for the layer after them.
 * Nothing between a scene's template and the layer forms a stacking context, so in `scene-interaction` everything
 * sorts together. The layer lets pointer events through; each scene handles its own.
 */
export const SceneLayerWrapper = ({
  layerHint,
  nodes,
  zIndex,
  children,
}: {
  layerHint: LayerHint;
  nodes: LayerNodes;
  zIndex: number;
  children?: ReactNode;
}) => (
  <div
    id={`scene-${layerHint}`}
    className={`outerStyle noClicks sceneLayer scene-${layerHint}`}
    style={{ zIndex: zIndex }}
  >
    {SCENES.map((scene) => {
      const sceneNodes = nodes[scene];
      return (
        isDefined(sceneNodes) && (
          <GameChallengeGrid
            key={scene}
            layer={scene}
            layerHint={layerHint}
            className={`innerStyle noClicks sceneGrid ${SCENE_BOX_CLASS}`}
          >
            {sceneNodes.map((node, index) => (
              <Fragment key={`${scene}-${layerHint}-grid-content-${index}`}>{node}</Fragment>
            ))}
          </GameChallengeGrid>
        )
      );
    })}
    {children}
  </div>
);

/** Layer holding the webcam preview ({@link CharacterCamera}). */
export const CharacterCameraLayerWrapper = ({
  style,
  zIndex,
  video,
  setVideo,
  characterStream,
  setCharacterStream,
  setAspectRatio: onAspectChange,
  onCameraError,
  showPreview = true,
  mirror,
}: LayerNodeProps) => (
  <div
    id="character-camera-layer"
    className="characterCamera"
    style={{ ...style, zIndex: zIndex, visibility: showPreview ? "visible" : "hidden" }}
  >
    <CharacterCamera
      video={video ?? null}
      setVideo={setVideo!}
      stream={characterStream}
      setStream={setCharacterStream!}
      onAspectChange={onAspectChange!}
      onError={onCameraError!}
      mirror={mirror!}
    />
  </div>
);

/** The box the whole camera image fills: the viewport, or a larger box when a 2.5D scene crops the image to its floor. */
const imageBoxStyle = (crop: CropPlacement | undefined): CSSProperties | undefined =>
  isDefined(crop)
    ? {
        width: `${crop.width * 100}%`,
        height: `${crop.height * 100}%`,
        left: `${crop.left * 100}%`,
        top: `${crop.top * 100}%`,
      }
    : undefined;

/**
 * Layer holding the debug overlay, over the camera image's box: the floor in a 2.5D scene, and each player's head,
 * hands and feet with the camera on. It takes no pointer events, so it never covers what the player touches.
 */
export const DebugLayerWrapper = ({ style, zIndex, players, corners, crop, mirror }: LayerNodeProps) => (
  <div
    id="debug-overlay-container"
    className="outerStyle noClicks"
    style={{ ...style, ...imageBoxStyle(crop), zIndex: zIndex, transform: mirror ? "scaleX(-1)" : undefined }}
  >
    <FloorOverlay className="innerStyle" corners={corners} players={players} shadeOffFloor />
  </div>
);

/** Layer holding the players' silhouettes (`CharacterCanvas`), which also reports the people it finds. */
export const CharacterCanvasLayerWrapper = ({
  style,
  zIndex,
  video,
  characterStream,
  aspectRatio,
  canvasRef,
  onPlayersChange,
  mirror,
  debug,
  corners,
  crop,
}: LayerNodeProps) => {
  const { showFps } = useAppConfig();
  return (
    // Clicks pass through to the game layers beneath; the silhouette is decoration
    <div
      id="character-canvas-container"
      className="outerStyle noClicks characterCanvasStack"
      style={imageBoxStyle(crop)}
    >
      <Suspense>
        <CharacterCanvas
          video={video ?? null}
          mediaStream={characterStream}
          className="innerStyle"
          style={{ ...style, transform: mirror ? "scaleX(-1)" : undefined, aspectRatio: aspectRatio, zIndex }}
          onPlayersChange={onPlayersChange}
          canvasRef={canvasRef}
          maskType={debug ? "colored" : "binary"}
          showStats={debug || showFps}
          showPeople={debug}
          floor={corners}
          mirrored={mirror}
          crop={crop}
        />
      </Suspense>
    </div>
  );
};

/**
 * Top layer, holding the {@link HeadsUpDisplay} across the top. It shares the bottom of its top-right bar with the layers
 * beneath as `--hud-height`, so the camera preview sits below it; that bar's width as `--hud-width`, and the top-left
 * bar's as `--hud-left`, so the debug readouts run along the top between them.
 */
export const HudLayerWrapper = ({ style, debug, onToggleDebug, onKeyword }: LayerNodeProps) => {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const hud = ref.current;
    const parent = hud?.parentElement;
    const left = hud?.querySelector("#hud-left");
    const right = hud?.querySelector("#hud-right");
    // ponytail: jsdom has no ResizeObserver; the browser tests check the placement
    if (!hud || !parent || !left || !right || typeof ResizeObserver === "undefined") return;
    const measure = () => {
      const box = parent.getBoundingClientRect();
      const bar = right.getBoundingClientRect();
      parent.style.setProperty("--hud-height", `${bar.bottom - box.top}px`);
      parent.style.setProperty("--hud-width", `${box.right - bar.left}px`);
      // A hidden bar (the menu popped out) has an empty box at the page's corner, so takes no room
      parent.style.setProperty("--hud-left", `${Math.max(0, left.getBoundingClientRect().right - box.left)}px`);
    };
    const resizes = new ResizeObserver(measure);
    resizes.observe(left);
    resizes.observe(right);
    return () => {
      resizes.disconnect();
      for (const name of ["--hud-height", "--hud-width", "--hud-left"]) parent.style.removeProperty(name);
    };
  }, []);
  return (
    <div
      ref={ref}
      id="hud-layer-container"
      className="hudStyle childClicksOnly"
      style={{ ...style, zIndex: LAYER_ORDER.hud }}
    >
      <HeadsUpDisplay debug={debug === true} onToggleDebug={onToggleDebug} onKeyword={onKeyword} />
    </div>
  );
};
