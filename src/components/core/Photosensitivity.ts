import { useSyncExternalStore } from "react";
import { useMediaQuery } from "@uidotdev/usehooks";

/** The local storage key that holds the player's photosensitivity flag: "true" when on, absent when off. */
const PHOTOSENSITIVE_KEY = "footsteps:photosensitive";

/** The browser's own announcement that the player prefers reduced motion. */
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/** The event that tells this tab's components the flag changed, as `storage` events only reach other tabs. */
const CHANGED_EVENT = "footsteps:photosensitive-changed";

/** Whether the player has asked for flashing to be reduced; off where storage can't be read. */
export const readPhotosensitive = (): boolean => {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(PHOTOSENSITIVE_KEY) === "true";
  } catch {
    return false;
  }
};

/** Whether motion should be kept safe right now, read outside a component: the flag, or the browser's preference. */
export const readSafeMotion = (): boolean =>
  readPhotosensitive() || (typeof window !== "undefined" && window.matchMedia(REDUCED_MOTION_QUERY).matches);

/** Saves the flag and tells every component in this tab. */
const writePhotosensitive = (on: boolean): void => {
  try {
    if (on) window.localStorage.setItem(PHOTOSENSITIVE_KEY, "true");
    else window.localStorage.removeItem(PHOTOSENSITIVE_KEY);
  } catch {
    // Without storage the flag can't be kept, but the page still changes for this visit
  }
  window.dispatchEvent(new Event(CHANGED_EVENT));
};

/** Calls `onChange` when the flag changes in this tab or another. */
const subscribe = (onChange: () => void): (() => void) => {
  window.addEventListener("storage", onChange);
  window.addEventListener(CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(CHANGED_EVENT, onChange);
  };
};

/** The player's photosensitivity flag, and a way to change it; every component using it updates together. */
export const usePhotosensitive = (): [boolean, (on: boolean) => void] => {
  const photosensitive = useSyncExternalStore(subscribe, readPhotosensitive, () => false);
  return [photosensitive, writePhotosensitive];
};

/** Whether flashing must be kept gentle: the player set the flag, or their browser asks for reduced motion. */
export const useSafeMotion = (): boolean => {
  const [photosensitive] = usePhotosensitive();
  const reducedMotion = useMediaQuery(REDUCED_MOTION_QUERY);
  return photosensitive || reducedMotion;
};
