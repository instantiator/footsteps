import { useEffect, useMemo } from "react";
import { useGameData } from "../../providers/GameDataHook";
import { useGameState } from "../../providers/GameStateHook";
import { progressOf } from "../core/logic/HudNavigation";
import { progressUrl } from "./GuideUrls";

/**
 * Sends the game's progress to the progress relay whenever it changes, for its guide to follow; renders nothing.
 * Only games with a guide send it.
 */
export default function ProgressSender() {
  const { gameId, gameData } = useGameData();
  const { gameState } = useGameState();
  const progress = useMemo(() => JSON.stringify(progressOf(gameState)), [gameState]);

  useEffect(() => {
    if (!gameData.gameGuide) return;
    // ponytail: a failed send is dropped. Static hosting has no relay, and the next change sends it all again
    fetch(progressUrl(gameId), { method: "POST", body: progress, keepalive: true }).catch(() => undefined);
  }, [gameId, gameData.gameGuide, progress]);

  return null;
}
