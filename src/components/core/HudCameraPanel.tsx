import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { loadCameraChoice, saveCameraChoice } from "../camera/CameraChoice";
import { listCameras } from "../camera/CameraSupport";
import { NO_CAMERA } from "../landing/CameraPicker";
import useAppConfig from "../../providers/AppConfigHook";
import { useGameData } from "../../providers/GameDataHook";
import { gameCameraRequirement } from "./logic/GamePermissionUtils";
import { confirmed, hudControlStyle, hudSelectStyle } from "./HudStyles";

/** The camera the game is streaming from now, or undefined while it has none. */
const activeDeviceId = (): string | undefined => {
  // ponytail: read from the page rather than threaded through the layout; the game's camera is the only video fed a stream
  for (const video of document.querySelectorAll("video")) {
    const stream = video.srcObject;
    if (stream && "getVideoTracks" in stream) return stream.getVideoTracks()[0]?.getSettings().deviceId;
  }
  return undefined;
};

/** Puts `noCamera` in the page's query, or takes it out, for the reload that follows. */
const setNoCameraQuery = (noCamera: boolean) => {
  const url = new URL(window.location.href);
  if (noCamera) url.searchParams.set("noCamera", "true");
  else url.searchParams.delete("noCamera");
  window.history.replaceState(window.history.state, "", url);
};

/**
 * The camera to play with, the one in use marked "(active)", No camera in a game that can do without one, and
 * Recalibrate. Select saves the camera chosen (or playing without one) and reloads the game, which keeps its progress
 * and plays on with that camera's calibration. Recalibrate saves it too, then leaves for the calibration page, which
 * comes back to the game once saved or closed.
 */
export default function HudCameraPanel() {
  const { gameId, gameData } = useGameData();
  const { noCamera } = useAppConfig();
  const navigate = useNavigate();
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState(() => (noCamera ? NO_CAMERA : (loadCameraChoice().deviceId ?? "")));
  const none = deviceId === NO_CAMERA;
  useEffect(() => {
    listCameras()
      .then(setCameras)
      .catch((error: unknown) => console.warn("Could not list the cameras:", error));
  }, []);
  // The picture size suits the camera it was chosen for, so a new camera opens at the app's size
  const save = () => saveCameraChoice({ ...loadCameraChoice(), deviceId: deviceId || undefined, size: undefined });
  const select = () => {
    if (!confirmed("Switch camera? The game reloads where it is.")) return;
    if (!none) save();
    setNoCameraQuery(none);
    void navigate(0);
  };
  const recalibrate = () => {
    if (!confirmed("Leave the game to recalibrate the camera?")) return;
    save();
    navigate(`/game/${gameId}/calibrate?back=play`);
  };
  const style = { ...hudControlStyle, flex: 1 };
  const active = activeDeviceId();
  return (
    <>
      <select
        aria-label="Selected camera"
        style={hudSelectStyle}
        value={deviceId}
        onChange={(event) => setDeviceId(event.target.value)}
      >
        <option value="">Default camera</option>
        {cameras.map((camera, i) => (
          <option key={camera.deviceId} value={camera.deviceId}>
            {camera.label || `Camera ${i + 1}`}
            {camera.deviceId === active && " (active)"}
          </option>
        ))}
        {gameCameraRequirement(gameData) === "enabled" && <option value={NO_CAMERA}>No camera</option>}
      </select>
      <div style={{ display: "flex", gap: 6 }}>
        <button style={style} onClick={select}>
          Select
        </button>
        <button style={style} disabled={none} onClick={recalibrate}>
          Recalibrate
        </button>
      </div>
    </>
  );
}
