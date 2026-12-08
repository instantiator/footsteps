import { useContext, useEffect, useMemo, useRef, useState } from "react";
import type { GameState } from "../../entities/state/GameState";
import { useGameData } from "../../providers/GameDataHook";
import { ResourceCacheContext } from "../../providers/ResourceCacheContext";
import { withResets } from "./logic/NamedResets";
import { getSceneSlots } from "./logic/RenderDataUtils";

/** The resources the scenes on screen list: those they need before showing, and those they'd like to have. */
interface SceneResourceLists {
  required: string[];
  cached: string[];
}

/**
 * What the scenes on screen list, each with its reset scenes: a reset scene waits for its parent's required
 * resources too, so the parent can follow it at once.
 */
export const sceneResourceLists = (state: GameState): SceneResourceLists => {
  const scenes = getSceneSlots(state).flatMap(({ scene }) => withResets(scene));
  const unique = (names: string[]) => [...new Set(names)];
  return {
    required: unique(scenes.flatMap((scene) => scene.requiredResources ?? [])),
    cached: unique(scenes.flatMap((scene) => scene.cachedResources ?? [])),
  };
};

/** The resource URLs for the scenes on screen, and how their downloads are going. */
export interface SceneResources {
  /** Every resource's URL: a blob URL for those held for the scenes on screen. */
  resources: Record<string, string>;
  /** Whether the scenes' required resources are downloaded (or failed, and fall back to their URLs). */
  ready: boolean;
  /** The fraction of the required bytes downloaded, or undefined while a total isn't known. */
  progress: number | undefined;
}

/** Blob URLs by resource name: those of the scenes on screen, and of the scenes before them (still fading out). */
interface HeldUrls {
  current: Record<string, string>;
  previous: Record<string, string>;
}

/** The fraction of the required bytes downloaded, or undefined while a total isn't known. */
const fractionOf = (progress: Map<string, [number, number | undefined]>): number | undefined => {
  const parts = [...progress.values()];
  if (parts.some(([, total]) => total === undefined)) return undefined;
  const total = parts.reduce((sum, [, size]) => sum + size!, 0);
  return total === 0 ? 1 : parts.reduce((sum, [loaded]) => sum + loaded, 0) / total;
};

/**
 * The game's resource URLs for the scenes on screen. On each change of scenes it waits for their required
 * resources, then gives them, and any of their cached resources already downloaded, blob URLs that stay the same
 * while the scenes show (so a playing video isn't restarted). Blob URLs are released two scene changes later, and
 * the cache lets go of a resource without a checksum, held only in memory, once no scene on screen lists it.
 * @returns the URLs; whether the scenes' required resources are ready; and the fraction downloaded, if known
 */
export function useSceneResources(state: GameState): SceneResources {
  const { resources, gameData } = useGameData();
  const cache = useContext(ResourceCacheContext);
  const key = useMemo(() => JSON.stringify(sceneResourceLists(state)), [state]);
  const held = useRef<HeldUrls>({ current: {}, previous: {} });
  const listed = useRef(new Set<string>());
  const [shown, setShown] = useState({ key: "", urls: {} as Record<string, string> });
  const [progress, setProgress] = useState<number | undefined>(undefined);

  useEffect(() => {
    if (!cache) return;
    const { required, cached } = JSON.parse(key) as SceneResourceLists;
    const nowListed = new Set([...required, ...cached]);
    for (const name of listed.current) {
      if (!nowListed.has(name) && !gameData.resources?.[name]?.sha256) cache.forget(name);
    }
    listed.current = nowListed;
    let cancelled = false;
    const downloads = new Map<string, [number, number | undefined]>(required.map((name) => [name, [0, undefined]]));
    const onProgress = (name: string) => (loaded: number, total: number | undefined) => {
      downloads.set(name, [loaded, total]);
      if (!cancelled) setProgress(fractionOf(downloads));
    };
    const blobOf = (name: string) =>
      cache.blob(name, onProgress(name)).then(
        (blob): [string, Blob] => [name, blob],
        (error: unknown) => console.warn(`Resource "${name}" couldn't be downloaded; using its URL:`, error),
      );
    void (async () => {
      const ready = await Promise.all(required.map(blobOf));
      const extras = cached.filter((name) => !required.includes(name) && cache.isDownloaded(name)).map(blobOf);
      const blobs = [...ready, ...(await Promise.all(extras))].filter((entry) => entry !== undefined);
      if (cancelled) return;
      const { current, previous } = held.current;
      const next = Object.fromEntries(
        blobs.map(([name, blob]) => [name, current[name] ?? previous[name] ?? URL.createObjectURL(blob)]),
      );
      const kept = new Set([...Object.values(next), ...Object.values(current)]);
      Object.values(previous).forEach((url) => kept.has(url) || URL.revokeObjectURL(url));
      held.current = { current: next, previous: current };
      setShown({ key, urls: next });
    })();
    return () => {
      cancelled = true;
    };
  }, [cache, key, gameData]);

  useEffect(
    () => () => Object.values({ ...held.current.previous, ...held.current.current }).forEach(URL.revokeObjectURL),
    [],
  );

  const urls = useMemo(() => ({ ...resources, ...shown.urls }), [resources, shown.urls]);
  return { resources: urls, ready: !cache || shown.key === key, progress };
}
