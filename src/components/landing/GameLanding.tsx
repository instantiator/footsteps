import { useMemo, useReducer, useState, type ComponentProps, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import type { GameData, GameId } from "../../entities/data/GameData";
import { clearGameState, loadGameState } from "../../entities/state/GameStateStorage";
import { useGameData } from "../../providers/GameDataHook";
import { downloadBlob } from "../../util/Download";
import { isDefined } from "../../util/ObjectUtils";
import { loadCameraChoice, sizeOf } from "../camera/CameraChoice";
import { cameraKeyOf } from "../camera/FloorCalibration";
import GameStylesheets from "../core/GameStylesheets";
import GuideButton from "../guide/GuideButton";
import { usePhotosensitive } from "../core/Photosensitivity";
import { gameQrCodes } from "../core/logic/GameQrCodes";
import { calibrationNeeded, gameCameraRequirement, gameUsesFloor } from "../core/logic/GamePermissionUtils";
import "./GamePanel.css";
import "./GameLanding.css";
import ButtonBar from "./ButtonBar";
import CameraPicker, { type CameraInUse } from "./CameraPicker";
import ClearAllCalibrations from "./ClearAllCalibrations";
import GameBadges from "./GameBadges";
import { useGamePageStyle } from "./GamePageStyle";
import GamePermissionPanel from "./GamePermissionPanel";
import LandingNotices from "./LandingNotices";
import PlanSpaceLink from "./PlanSpaceLink";
import { printablesZip } from "./QrPrintables";
import { useGamePermissions } from "./useGamePermissions";
import { usePageTitle } from "../../util/PageTitle";

/**
 * The bar along the bottom: back to the games, planning the space in a new tab, printing QR codes, the game's guide
 * and setup guide where it has them, clearing the floors where the game uses one, and starting.
 */
function ActionBar({
  planCamera,
  printables,
  guides,
  onClearAll,
  saved,
  ready,
  onContinue,
  onNewGame,
}: {
  planCamera: CameraInUse | undefined;
  printables: ReactNode;
  guides: ReactNode;
  onClearAll: (() => void) | undefined;
  saved: boolean;
  ready: boolean;
  onContinue: () => void;
  onNewGame: () => void;
}) {
  return (
    <ButtonBar
      start={
        <>
          <Link className="game-button" to="/">
            Back
          </Link>
          <PlanSpaceLink camera={planCamera} />
          {printables}
          {guides}
          {onClearAll && <ClearAllCalibrations onCleared={onClearAll} />}
        </>
      }
      end={
        <>
          {saved && (
            <button type="button" className="game-button" disabled={!ready} onClick={onContinue}>
              Continue
            </button>
          )}
          <button type="button" className="game-button" disabled={!ready} onClick={onNewGame}>
            New game
          </button>
        </>
      }
    />
  );
}

/** Downloads the codes a game expects, to print, as `<game>.printables.zip`; nothing for a game without codes. */
function QrPrintablesButton({ gameId, codes }: { gameId: GameId; codes: string[] }) {
  const [busy, setBusy] = useState(false);
  if (codes.length === 0) return null;
  const download = () => {
    setBusy(true);
    printablesZip(codes)
      .then((zip) => downloadBlob(zip, `${gameId}.printables.zip`))
      .catch((error: unknown) => window.alert(`Could not make the QR codes: ${String(error)}`))
      .finally(() => setBusy(false));
  };
  return (
    <button type="button" className="game-button" disabled={busy} onClick={download}>
      QR codes
    </button>
  );
}

/** The Guide button, and a link to the setup guide in a new tab, for a game that has them. */
function GuideButtons({ gameId, gameData }: { gameId: GameId; gameData: GameData }) {
  return (
    <>
      {gameData.gameGuide && <GuideButton gameId={gameId} className="game-button" />}
      {gameData.setupGuide && (
        <Link className="game-button" to={`/game/${gameId}/setup`} target="_blank" rel="noreferrer">
          Setup
        </Link>
      )}
    </>
  );
}

/** The camera's configuration, in its own panel. */
function CameraPanel(props: ComponentProps<typeof CameraPicker>) {
  return (
    <section className="game-panel game-landing-panel game-camera-panel" aria-labelledby="camera-configuration">
      <h2 id="camera-configuration">Camera configuration</h2>
      <CameraPicker {...props} />
    </section>
  );
}

/** The player's accessibility settings, in a panel that starts folded up. */
function AccessibilityPanel() {
  const [photosensitive, setPhotosensitive] = usePhotosensitive();
  return (
    <details className="game-panel game-landing-panel game-landing-fold">
      <summary>
        <h2>Accessibility</h2>
      </summary>
      <label>
        <input type="checkbox" checked={photosensitive} onChange={(event) => setPhotosensitive(event.target.checked)} />{" "}
        Reduce flashing (photosensitivity)
      </label>
      <p>Softens and slows flashes such as lightning, and lightens darkness to make up for them.</p>
    </details>
  );
}

/**
 * Whether the camera is ready to play: granted where it's required, and calibrated where the game uses the floor, unless
 * the player plays without it. What's still needed is given as warnings for the preview.
 */
const useCameraReadiness = (gameData: GameData, cameraGranted: boolean, canStart: boolean) => {
  const [camera, setCamera] = useState<CameraInUse>(() => {
    const choice = loadCameraChoice();
    return { key: cameraKeyOf(choice), label: "", size: sizeOf(choice) };
  });
  // Calibrations live in storage, so resetting or clearing one re-renders to read it again
  const [, calibrationChanged] = useReducer((count: number) => count + 1, 0);
  const [noCamera, setNoCamera] = useState(false);
  const needsCalibration = !noCamera && calibrationNeeded(gameData, cameraGranted, camera.key);
  const warnings = [!canStart && "Camera required", needsCalibration && "Not yet calibrated"].filter(
    (warning) => typeof warning === "string",
  );
  const ready = canStart && !needsCalibration;
  const planCamera = noCamera ? undefined : camera;
  return { setCamera, calibrationChanged, noCamera, setNoCamera, ready, warnings, planCamera };
};

/** The game's title, indicators, description and notices, and the tab's title. */
function TitlePanel({ gameData, saved }: { gameData: GameData; saved: ReturnType<typeof loadGameState> }) {
  usePageTitle(`Launch: ${gameData.title}`);
  return (
    <div className="game-panel game-landing-panel game-landing-title">
      <h1>{gameData.title}</h1>
      <GameBadges gameData={gameData} saved={saved} />
      <p>{gameData.description}</p>
      <LandingNotices />
    </div>
  );
}

/**
 * The game's landing page: its tile graphic behind the game's title and details, the permissions and the camera's
 * configuration, over a bar of buttons to plan the space and to start.
 */
export default function GameLanding() {
  const { gameId, gameData } = useGameData();
  const navigate = useNavigate();
  const pageStyle = useGamePageStyle();
  const { permissions, states, granting, grant, canStart } = useGamePermissions(gameData);
  const savedState = useMemo(() => loadGameState(gameId, gameData), [gameId, gameData]);
  const cameraRequirement = gameCameraRequirement(gameData);
  const cameraGranted = states.camera === "granted";
  const readiness = useCameraReadiness(gameData, cameraGranted, canStart);
  const { noCamera, ready } = readiness;
  const playPath = `/game/${gameId}/play${noCamera ? "?noCamera=true" : ""}`;

  const startNewGame = () => {
    if (isDefined(savedState) && !window.confirm("Start a new game? The saved game will be lost.")) return;
    clearGameState(gameId);
    navigate(playPath);
  };

  return (
    <div className="game-landing" style={pageStyle}>
      <GameStylesheets />
      <div className="game-landing-content">
        <TitlePanel gameData={gameData} saved={savedState} />
        <div className="game-landing-side">
          <div className="game-landing-folds">
            {permissions.length > 0 && (
              <GamePermissionPanel permissions={permissions} states={states} granting={granting} onGrant={grant} />
            )}
            <AccessibilityPanel />
          </div>
          {permissions.length > 0 && cameraRequirement && (
            <CameraPanel
              granted={cameraGranted}
              calibrateTo={gameUsesFloor(gameData) ? `/game/${gameId}/calibrate` : undefined}
              onCameraChange={readiness.setCamera}
              onCalibrationChange={readiness.calibrationChanged}
              noCamera={
                cameraRequirement === "enabled" ? { checked: noCamera, onChange: readiness.setNoCamera } : undefined
              }
              warnings={readiness.warnings}
            />
          )}
        </div>
      </div>
      <ActionBar
        planCamera={readiness.planCamera}
        printables={<QrPrintablesButton gameId={gameId} codes={gameQrCodes(gameData)} />}
        guides={<GuideButtons gameId={gameId} gameData={gameData} />}
        onClearAll={cameraRequirement && gameUsesFloor(gameData) ? readiness.calibrationChanged : undefined}
        saved={isDefined(savedState)}
        ready={ready}
        onContinue={() => navigate(playPath)}
        onNewGame={startNewGame}
      />
    </div>
  );
}
