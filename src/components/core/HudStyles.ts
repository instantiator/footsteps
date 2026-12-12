import type { CSSProperties } from "react";

/** The HUD controls' shared look, in the app's font rather than the game's. */
export const hudControlStyle: CSSProperties = {
  margin: 0,
  padding: "4px 8px",
  fontSize: "0.85em",
  fontFamily: "var(--app-font)",
  lineHeight: "normal",
};

/** Asks before an action that leaves or changes the game; the browser's own dialog. */
export const confirmed = (question: string): boolean => window.confirm(question);
