import { useState, type CSSProperties } from "react";
import { useWakeLock } from "./WakeLockHook";

/**
 * Small, in the top-left corner: away from the floor, where players stand, and from the HUD at the top right. Only its
 * button takes clicks.
 */
const NOTICE_STYLE: CSSProperties = {
  position: "fixed",
  top: "8px",
  left: "8px",
  maxWidth: "min(24rem, 60vw)",
  zIndex: 1000,
  display: "flex",
  alignItems: "center",
  gap: "8px",
  padding: "4px 4px 4px 12px",
  borderRadius: "6px",
  background: "rgba(0, 0, 0, 0.75)",
  color: "#fff",
  fontFamily: "system-ui, sans-serif",
  fontSize: "14px",
  pointerEvents: "none",
};

/**
 * Keeps the screen awake while `active`, and where the browser can't, tells the player once that the device may sleep
 * during play, in a notice they can dismiss. Keeping it awake is then up to them.
 */
export default function WakeLockNotice({ active }: { active: boolean }) {
  const mayLapse = useWakeLock(active);
  const [dismissed, setDismissed] = useState(false);
  if (!mayLapse || dismissed) return null;
  return (
    <div role="status" style={NOTICE_STYLE}>
      This device may go to sleep during play: keep it awake, or plugged in.
      <button
        type="button"
        aria-label="Dismiss"
        style={{ pointerEvents: "auto", cursor: "pointer" }}
        onClick={() => setDismissed(true)}
      >
        ×
      </button>
    </div>
  );
}
