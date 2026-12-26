import { useEffect, useRef, useState } from "react";
import type { GameData, GameId } from "../../entities/data/GameData";
import type { GameProgressData } from "../core/logic/HudNavigation";
import { progressUrl } from "./GuideUrls";

/** How long the guide waits to reconnect after the relay closes its stream, eg. when the server has no relay. */
export const RECONNECT_MS = 30_000;

/** Whether a value is a game's progress, as the relay sends it. */
const isProgress = (value: unknown): value is GameProgressData =>
  typeof value === "object" &&
  value !== null &&
  "solved" in value &&
  Array.isArray(value.solved) &&
  "stageId" in value &&
  "challengeId" in value;

/** A progress event's data, or undefined if it isn't a game's progress. */
const parseProgress = (data: string): GameProgressData | undefined => {
  try {
    const value: unknown = JSON.parse(data);
    return isProgress(value) ? value : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Listens to the game's progress from the progress relay, calling `onProgress` with each update, the latest first.
 * The browser reconnects a dropped stream itself; one the relay refuses (or a server without one) is tried again
 * after {@link RECONNECT_MS}.
 * @returns whether the guide is connected
 */
export const useGameProgress = (gameId: GameId, onProgress: (progress: GameProgressData) => void): boolean => {
  const [connected, setConnected] = useState(false);
  const handler = useRef(onProgress);
  useEffect(() => {
    handler.current = onProgress;
  });

  useEffect(() => {
    let source: EventSource | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      const opened = new EventSource(progressUrl(gameId));
      source = opened;
      opened.onopen = () => setConnected(true);
      opened.onmessage = (event: MessageEvent<string>) => {
        const progress = parseProgress(event.data);
        if (progress !== undefined) handler.current(progress);
      };
      opened.onerror = () => {
        setConnected(false);
        if (opened.readyState === EventSource.CLOSED) retry = setTimeout(open, RECONNECT_MS);
      };
    };
    open();
    return () => {
      source?.close();
      clearTimeout(retry);
    };
  }, [gameId]);

  return connected;
};

/** The stage and challenge a following guide shows. */
export interface FollowTarget {
  /** The stage open, or the next to play while an overview shows. */
  stageId: string;
  /** The challenge on show, or the stage's first unsolved one; undefined if it has none. */
  challengeId?: string;
}

/** Where a following guide goes for the game's progress; undefined once every challenge is solved. */
export const followTarget = (gameData: GameData, progress: GameProgressData): FollowTarget | undefined => {
  const unsolved = (stageId: string) =>
    gameData.stages
      .find(({ id }) => id === stageId)
      ?.challenges.find(({ id }) => !progress.solved.includes(`${stageId}/${id}`))?.id;
  const stageId = progress.stageId ?? gameData.stages.find(({ id }) => unsolved(id) !== undefined)?.id;
  if (stageId === undefined) return undefined;
  return { stageId, challengeId: (progress.stageId !== null ? progress.challengeId : null) ?? unsolved(stageId) };
};
