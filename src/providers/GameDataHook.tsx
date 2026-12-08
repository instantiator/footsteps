import { useContext } from "react";
import { GameDataContext } from "./GameDataContext";

/** The loaded game; only usable beneath a `GameDataProvider` that has finished loading. */
export function useGameData() {
  return useContext(GameDataContext);
}
