import { useCallback, useEffect, useState } from "react";
import { isDefined } from "../../util/ObjectUtils";

/** The document's fullscreen state, and a way to toggle it. */
interface Fullscreen {
  /** True while the document is in fullscreen, or fills the viewport in its place. */
  isFullscreen: boolean;
  /** Enters fullscreen, or leaves it when already there. */
  toggle: () => void;
  /** True where the browser has no fullscreen (iPhone Safari), so the toggle fills the viewport instead. */
  isFallback: boolean;
}

/** The class on the document that makes the game fill the viewport where the browser has no fullscreen. */
export const FILLS_VIEWPORT_CLASS = "fills-viewport";

/**
 * Whether the document is in fullscreen, and a way to toggle it.
 *
 * NB. Browsers only allow fullscreen from a user gesture, so `toggle` belongs on a button.
 */
export default function useFullscreen(): Fullscreen {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fillsViewport, setFillsViewport] = useState(false);

  // Follow every change, including ones the browser makes without the button (Esc, or leaving the tab)
  useEffect(() => {
    const update = () => setIsFullscreen(isDefined(document.fullscreenElement));
    update();
    document.addEventListener("fullscreenchange", update);
    return () => document.removeEventListener("fullscreenchange", update);
  }, []);

  // Without fullscreen, the game fills the visible viewport instead; it is all CSS can do
  useEffect(() => {
    document.documentElement.classList.toggle(FILLS_VIEWPORT_CLASS, fillsViewport);
    return () => document.documentElement.classList.remove(FILLS_VIEWPORT_CLASS);
  }, [fillsViewport]);

  // Ask the browser to enter or leave fullscreen, warning rather than failing when it refuses
  const toggle = useCallback(() => {
    if (!document.fullscreenEnabled) {
      setFillsViewport((fills) => !fills);
      return;
    }
    const request = isDefined(document.fullscreenElement)
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    void request.catch((error: unknown) => console.warn("Could not toggle full screen:", error));
  }, []);

  const isFallback = typeof document !== "undefined" && !document.fullscreenEnabled;
  return { isFullscreen: isFullscreen || fillsViewport, toggle, isFallback };
}
