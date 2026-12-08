import { useId } from "react";
import { loadCameraChoice } from "../camera/CameraChoice";
import type { GameSceneMode } from "../../entities/data/scenes/GameSceneData";
import type { SetupConstants, SetupInputs, SetupResult } from "./SetupCalculations";
import { sceneCrop, screenScene, type ScreenLine } from "./SetupProjection";

/** The screen's frame around its picture, in metres. */
const BEZEL = 0.02;

const metres = (value: number) => `${value.toFixed(2)} m`;

/**
 * What the screen shows of the room from the recommended camera position: the room's floor, walls and ceiling as a
 * wireframe, the game floor shaded, the tallest player at its front and back, and the picture's edge kept clear for
 * tracking dashed. As a 2D game shows it, the picture is the camera's own, unmirrored, fitted to the screen; as a 2.5D
 * game does, it is cropped to the floor, fills the scene box, and is mirrored if the game's camera choice is.
 */
export default function SetupScreenView({
  plan,
  inputs,
  constants,
  view,
  onView,
}: {
  plan: SetupResult;
  inputs: SetupInputs;
  constants: SetupConstants;
  /** Which kind of game's screen to show. */
  view: GameSceneMode;
  onView: (view: GameSceneMode) => void;
}) {
  // React's ids can hold characters that break an SVG `url(#…)` reference
  const id = useId().replace(/[^\w-]/g, "");
  if (plan.floorWidth <= 0 || plan.floorDepth <= 0) return null;

  const scene = screenScene(plan, inputs, constants);
  const { picture, clear, lines, floor } = scene;
  const mirrored = loadCameraChoice().mirror;
  const crop = view === "2.5D" ? sceneCrop(scene, constants, mirrored) : undefined;
  const { screenWidth, screenHeight } = constants;
  const frame = { x: -BEZEL, y: -BEZEL, width: screenWidth + 2 * BEZEL, height: screenHeight + 2 * BEZEL };
  const linesOf = (kind: ScreenLine["kind"]) =>
    lines
      .filter((line) => line.kind === kind)
      .map(({ x1, y1, x2, y2 }, i) => (
        <line key={i} className={`setup-screen-${kind}`} x1={x1} y1={y1} x2={x2} y2={y2} />
      ));

  return (
    <figure className="setup-screen-view">
      <svg viewBox={[frame.x, frame.y, frame.width, frame.height].join(" ")} aria-labelledby={`${id}-title`}>
        <title id={`${id}-title`}>What the screen shows of the room and the game floor</title>
        <defs>
          <clipPath id={`${id}-picture`}>
            <rect {...(crop?.clip ?? picture)} />
          </clipPath>
        </defs>
        <rect className="setup-screen-bezel" {...frame} />
        <rect className="setup-screen-glass" x={0} y={0} width={screenWidth} height={screenHeight} />
        <g transform={crop?.transform}>
          <g clipPath={`url(#${id}-picture)`}>
            <rect className="setup-screen-picture" {...picture} />
            {linesOf("room")}
            {floor && (
              <polygon className="setup-screen-floor" points={floor.map((point) => point.join(",")).join(" ")} />
            )}
            {linesOf("player")}
            <rect className="setup-screen-clear" {...clear} />
          </g>
        </g>
      </svg>
      <ScreenCaption {...{ constants, view, onView, id }} cropped={crop !== undefined} mirrored={mirrored} />
    </figure>
  );
}

/** Says what the screen view shows, with the switch between a 2D and a 2.5D game's screen. */
function ScreenCaption({
  constants: { screenWidth, screenHeight },
  view,
  onView,
  id,
  cropped,
  mirrored,
}: {
  constants: SetupConstants;
  view: GameSceneMode;
  onView: (view: GameSceneMode) => void;
  id: string;
  cropped: boolean;
  mirrored: boolean;
}) {
  return (
    <figcaption>
      <fieldset className="setup-screen-modes">
        <legend>Show the screen of</legend>
        {(["2D", "2.5D"] as const).map((mode) => (
          <label key={mode}>
            <input type="radio" name={`${id}-view`} checked={view === mode} onChange={() => onView(mode)} />
            {mode === "2D" ? "a 2D game" : "a 2.5D game"}
          </label>
        ))}
      </fieldset>{" "}
      On a {metres(screenWidth)} × {metres(screenHeight)} screen,{" "}
      {cropped
        ? `as a 2.5D game shows it: cropped to the floor${mirrored ? ", and mirrored, as the game's camera is" : ""}`
        : "as the camera sees it (unmirrored)"}
      : the game floor is shaded, and the dashed line marks the edge of the picture kept clear for tracking.
    </figcaption>
  );
}
