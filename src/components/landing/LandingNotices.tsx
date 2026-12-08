import { useSyncExternalStore } from "react";

/** Follows the browser's online and offline events. */
const subscribeToNetwork = (onChange: () => void): (() => void) => {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
};

/** Whether the browser says it is online; prerendered pages assume it is. */
const useOnline = (): boolean =>
  useSyncExternalStore(
    subscribeToNetwork,
    () => navigator.onLine,
    () => true,
  );

/**
 * Notes for the player before they start: a reminder to plug the device in, as a camera game is hungry and long, and a
 * warning while the browser is offline, naming what won't load.
 */
export default function LandingNotices() {
  const online = useOnline();
  return (
    <div className="game-landing-notices">
      {!online && (
        <p role="alert">
          You&apos;re offline. Anything this game loads from the internet, such as its fonts, remote media and the
          camera&apos;s other tracking models, won&apos;t load until you&apos;re back online.
        </p>
      )}
      <p>Plug the device in: the camera and the game use a lot of power, and a game can take a while.</p>
    </div>
  );
}
