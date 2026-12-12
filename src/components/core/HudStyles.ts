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

/** A bold chevron, drawn so the HUD's lists read clearly as dropdowns. */
const CHEVRON =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath d='M1 1.5l5 5 5-5' fill='none' stroke='%23222' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E\")";

/** The HUD's dropdowns: the browser's own arrow replaced by a bold chevron, inset from the right edge. */
export const hudSelectStyle: CSSProperties = {
  ...hudControlStyle,
  appearance: "none",
  padding: "6px 2.4em 6px 8px",
  background: `#fff ${CHEVRON} no-repeat right 0.7em center / 0.9em`,
  border: "1px solid #888",
  borderRadius: 4,
  color: "#111",
};

/** Asks before an action that leaves or changes the game: the browser's own dialog, in the window being used. */
export const confirmed = (question: string): boolean => askingWindow().confirm(question);
