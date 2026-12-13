import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { loadCameraChoice, saveCameraChoice } from "../camera/CameraChoice";
import { listCameras } from "../landing/useCameraPicker";
import { useGameData } from "../../providers/GameDataHook";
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

/**
 * The camera to play with, the one in use marked "(active)", and Recalibrate. Select saves the camera chosen and reloads the game, which keeps its
 * progress and plays on with that camera's calibration. Recalibrate saves it too, then leaves for the calibration
 * page, which comes back to the game once saved or closed.
 */
export default function HudCameraPanel() {
  const { gameId } = useGameData();
  const navigate = useNavigate();
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState(() => loadCameraChoice().deviceId ?? "");
  useEffect(() => {
    listCameras()
      .then(setCameras)
      .catch((error: unknown) => console.warn("Could not list the cameras:", error));
  }, []);
  // The picture size suits the camera it was chosen for, so a new camera opens at the app's size
  const save = () => saveCameraChoice({ ...loadCameraChoice(), deviceId: deviceId || undefined, size: undefined });
  const select = () => {
    if (!confirmed("Switch camera? The game reloads where it is.")) return;
    save();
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
      </select>
      <div style={{ display: "flex", gap: 6 }}>
        <button style={style} onClick={select}>
          Select
        </button>
        <button style={style} onClick={recalibrate}>
          Recalibrate
        </button>
      </div>
    </>
  );
}
