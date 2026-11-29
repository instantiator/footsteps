import { useEffect, useMemo, type ReactNode } from "react";
import { useGameState } from "../../providers/GameStateHook";
import useAppConfig from "../../providers/AppConfigHook";
import { AppConfigContext } from "../../providers/AppConfigContext";
import { PlayTestContext, type PlayTest } from "./PlayTestContext";

/**
 * Gives the HUD the play-test settings, and everything beneath the app config with them in force. Skipping reset scenes
 * goes into the game's session, where rendering and rules read it (`ponytail:` set after the first render, so a reset
 * scene showing first may flash).
 */
export default function PlayTestProvider({ playTest, children }: { playTest: PlayTest; children: ReactNode }) {
  const config = useAppConfig();
  const { setGameState } = useGameState();
  const { skipResets } = playTest.settings;
  useEffect(
    () =>
      setGameState((state) =>
        state.session.skipResets === skipResets ? state : { ...state, session: { ...state.session, skipResets } },
      ),
    [skipResets, setGameState],
  );
  const tested = useMemo(() => ({ ...config, ...playTest.settings }), [config, playTest.settings]);
  return (
    <PlayTestContext.Provider value={playTest}>
      <AppConfigContext.Provider value={tested}>{children}</AppConfigContext.Provider>
    </PlayTestContext.Provider>
  );
}
