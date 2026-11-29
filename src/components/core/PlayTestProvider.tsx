import { useMemo, type ReactNode } from "react";
import useAppConfig from "../../providers/AppConfigHook";
import { AppConfigContext } from "../../providers/AppConfigContext";
import { PlayTestContext, type PlayTest } from "./PlayTestContext";

/** Gives the HUD the play-test settings, and everything beneath the app config with them in force. */
export default function PlayTestProvider({ playTest, children }: { playTest: PlayTest; children: ReactNode }) {
  const config = useAppConfig();
  const tested = useMemo(() => ({ ...config, ...playTest.settings }), [config, playTest.settings]);
  return (
    <PlayTestContext.Provider value={playTest}>
      <AppConfigContext.Provider value={tested}>{children}</AppConfigContext.Provider>
    </PlayTestContext.Provider>
  );
}
