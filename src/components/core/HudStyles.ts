import type { CSSProperties } from "react";
import { askingWindow } from "./HudPopout";

/** The HUD controls' shared look, in the app's font rather than the game's. */
export const hudControlStyle: CSSProperties = {
  margin: 0,
  padding: "4px 8px",
  fontSize: "0.85em",
  fontFamily: "var(--app-font)",
  lineHeight: "normal",
};

/** A bold chevron, as two gradient triangles meeting in a "v", so the HUD's lists read clearly as dropdowns. */
const CHEVRON = {
  backgroundImage:
    "linear-gradient(45deg, transparent 50%, #222 50%), linear-gradient(135deg, #222 50%, transparent 50%)",
  backgroundPosition: "right 1.15em center, right 0.75em center",
  backgroundSize: "0.4em 0.4em",
  backgroundRepeat: "no-repeat",
};

/** The HUD's dropdowns: the browser's own arrow replaced by a bold chevron, inset from the right edge. */
export const hudSelectStyle: CSSProperties = {
  ...hudControlStyle,
  ...CHEVRON,
  appearance: "none",
  padding: "6px 2.4em 6px 8px",
  backgroundColor: "#fff",
  border: "1px solid #888",
  borderRadius: 4,
  color: "#111",
};

/** Asks before an action that leaves or changes the game: the browser's own dialog, in the window being used. */
export const confirmed = (question: string): boolean => askingWindow().confirm(question);
