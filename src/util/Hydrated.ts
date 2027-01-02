import { useSyncExternalStore } from "react";

/** Nothing to follow: whether the page has hydrated changes only once, when React re-renders after hydration. */
const subscribeToNothing = () => () => {
  // Nothing was subscribed to, so there's nothing to undo
};

/**
 * Whether the page has hydrated: false while prerendering and while hydrating the prerendered HTML, true from the
 * render after. Read what a prerender can't know (the URL hash, the time, the browser) only once this is true, so the
 * first render matches the HTML and React keeps it rather than drawing the page again.
 */
export const useHydrated = (): boolean =>
  useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );
