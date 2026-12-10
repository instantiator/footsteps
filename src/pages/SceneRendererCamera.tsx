import { useEffect, useState, type MouseEvent } from "react";
import { Link } from "react-router";
import { loadCameraChoice, saveCameraChoice, type CameraChoice } from "../components/camera/CameraChoice";
import { CameraSelect } from "../components/landing/CameraPicker";

/** Where the scene renderer calibrates the chosen camera, returning to the renderer when done. */
const SCENE_RENDERER_CALIBRATE_PATH = "/scene-renderer/calibrate";

/** What leaving with unsaved edits warns. */
const LEAVE_WARNING = "Leave the scene renderer? Your edits here aren't saved: copy out anything you want to keep.";

/** The cameras the browser lists, followed as they come and go; named once the camera permission is granted. */
const useCameras = (): MediaDeviceInfo[] => {
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    if (!("mediaDevices" in navigator)) return;
    const { mediaDevices } = navigator;
    const list = () => {
      mediaDevices
        .enumerateDevices()
        .then((devices) => setCameras(devices.filter(({ kind }) => kind === "videoinput")))
        .catch((error: unknown) => console.warn("Could not list the cameras:", error));
    };
    list();
    mediaDevices.addEventListener("devicechange", list);
    return () => mediaDevices.removeEventListener("devicechange", list);
  }, []);
  return cameras;
};

/** Props for {@link SceneRendererCamera}. */
interface SceneRendererCameraProps {
  /** Whether there are edits that leaving the page would lose. */
  edited: boolean;
  /** Called with the new choice once a camera is picked, so the preview restarts with it. */
  onChange: (choice: CameraChoice) => void;
}

/**
 * The camera the preview plays by, saved as the player's choice, and a link to calibrate it that comes back here,
 * asking first when leaving would lose edits.
 */
export default function SceneRendererCamera({ edited, onChange }: SceneRendererCameraProps) {
  const cameras = useCameras();
  const [choice, setChoice] = useState(loadCameraChoice);
  const choose = (deviceId: string | undefined) => {
    const next = { ...choice, deviceId, size: undefined };
    saveCameraChoice(next);
    setChoice(next);
    onChange(next);
  };
  const confirmLeave = (event: MouseEvent) => {
    if (edited && !window.confirm(LEAVE_WARNING)) event.preventDefault();
  };
  return (
    <span className="scene-camera">
      <CameraSelect
        choice={choice}
        cameras={cameras}
        activeDeviceId={undefined}
        noCamera={undefined}
        onChoose={choose}
      />
      <Link to={SCENE_RENDERER_CALIBRATE_PATH} onClick={confirmLeave}>
        Calibrate
      </Link>
    </span>
  );
}
