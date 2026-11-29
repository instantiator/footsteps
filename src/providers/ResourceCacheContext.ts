import { createContext } from "react";
import type { ResourceCache } from "./ResourceCache";

/** The game's resource cache; undefined outside a game, where resources load as plain URLs. */
export const ResourceCacheContext = createContext<ResourceCache | undefined>(undefined);
