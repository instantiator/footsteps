import { useEffect, useState, type ReactNode } from "react";
import { cachedResourceNames } from "../components/core/logic/NamedResets";
import type { GameData } from "../entities/data/GameData";
import { ResourceCache } from "./ResourceCache";
import { ResourceCacheContext } from "./ResourceCacheContext";

interface ResourceCacheProviderProps {
  gameData: GameData;
  /** The game's resources, resolved to URLs. */
  resources: Record<string, string>;
  children: ReactNode;
}

/**
 * Holds a cache of the game's resources, and from the moment the game is chosen downloads, in the background, every
 * resource its scenes list (`requiredResources`, `cachedResources`). Remount it (by key) for another game.
 */
export default function ResourceCacheProvider({ gameData, resources, children }: ResourceCacheProviderProps) {
  const [cache] = useState(
    () =>
      new ResourceCache(
        Object.fromEntries(
          Object.entries(resources).map(([name, url]) => [name, { url, sha256: gameData.resources?.[name]?.sha256 }]),
        ),
      ),
  );
  useEffect(() => void cache.prefetch(cachedResourceNames(gameData)), [cache, gameData]);
  return <ResourceCacheContext.Provider value={cache}>{children}</ResourceCacheContext.Provider>;
}
