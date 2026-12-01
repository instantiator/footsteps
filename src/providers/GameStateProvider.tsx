import { useCallback, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { applyShowResets } from "../components/core/logic/GameRuleUtils";
import type { GameId } from "../entities/data/GameData";
import { createBlankGameState, type GameState } from "../entities/state/GameState";
import { loadGameState, saveGameState } from "../entities/state/GameStateStorage";
import { useGameData } from "./GameDataHook";
import { GameStateContext } from "./GameStateContext";

/** Runs `task` when the browser is idle (or shortly, where it can't say), and returns how to cancel it. */
const whenIdle = (task: () => void): (() => void) => {
  if (typeof requestIdleCallback === "function") {
    const handle = requestIdleCallback(task, { timeout: IDLE_SAVE_TIMEOUT_MS });
    return () => cancelIdleCallback(handle);
  }
  const timer = setTimeout(task, IDLE_SAVE_TIMEOUT_MS);
  return () => clearTimeout(timer);
};

/** The longest a change waits to be saved while the browser stays busy. */
const IDLE_SAVE_TIMEOUT_MS = 1000;

/**
 * Saves progress when the browser is idle, so a burst of rule changes saves once and never holds up play. Any change
 * still waiting is saved at once as the game closes or the page is hidden.
 */
const useIdleSave = (gameId: GameId, gameState: GameState): void => {
  const latest = useRef(gameState);
  const lastSaved = useRef(gameState);
  const cancelPending = useRef<(() => void) | undefined>(undefined);

  const save = useCallback(() => {
    cancelPending.current?.();
    cancelPending.current = undefined;
    if (latest.current === lastSaved.current) return;
    saveGameState(gameId, latest.current);
    lastSaved.current = latest.current;
  }, [gameId]);

  useEffect(() => {
    latest.current = gameState;
    if (gameState !== lastSaved.current) cancelPending.current ??= whenIdle(save);
  }, [gameState, save]);

  useEffect(() => {
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("pagehide", save);
      save();
    };
  }, [save]);
};

/**
 * Holds the player's progress, starting from saved progress when there is any, and saves each change.
 * Every change also resets the state of scenes that it shows, if they ask for that.
 */
export default function GameStateProvider({ children }: { children: ReactNode }) {
  const { gameId, gameData } = useGameData();
  const [gameState, setRawGameState] = useState<GameState>(() =>
    applyShowResets(undefined, loadGameState(gameId, gameData) ?? createBlankGameState(gameData)),
  );
  const setGameState = useCallback<Dispatch<SetStateAction<GameState>>>(
    (action) =>
      setRawGameState((previous) =>
        applyShowResets(previous, typeof action === "function" ? action(previous) : action),
      ),
    [],
  );
  useIdleSave(gameId, gameState);

  return <GameStateContext.Provider value={{ gameState, setGameState }}>{children}</GameStateContext.Provider>;
}
