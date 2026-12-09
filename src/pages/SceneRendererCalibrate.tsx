import CalibrationView from "../components/landing/CalibrationView";
import AppConfigProvider from "../providers/AppConfigProvider";

/** Calibrates the floor for the scene renderer's chosen camera, then returns to the renderer. */
export default function SceneRendererCalibrate() {
  return (
    <AppConfigProvider>
      <CalibrationView backTo="/scene-renderer" title="Scene renderer" />
    </AppConfigProvider>
  );
}
