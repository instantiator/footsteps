import { createContext, useCallback, useMemo, useState } from "react";
import type { AppConfig } from "../../config/AppConfig";
import useAppConfig from "../../providers/AppConfigHook";

/** What a play-tester can change from the HUD while playing. */
export type PlayTestSettings = Pick<AppConfig, "debug" | "skipResets" | "playerScale" | "motionGain">;

/** The play-test settings in force, and how to change them. */
export interface PlayTest {
  /** The settings in force. */
  settings: PlayTestSettings;
  /** Changes some settings, for the rest of the game; they aren't saved. */
  change: (changes: Partial<PlayTestSettings>) => void;
  /** Switches the debug aids on or off. */
  toggleDebug: () => void;
  /** Returns every setting to what the game started with: the query's, the calibration's, or the defaults. */
  reset: () => void;
  /** Counts resets, so fields showing the settings can start again from them. */
  resets: number;
}

/** The game's play-test settings, for the HUD; undefined outside a game. */
export const PlayTestContext = createContext<PlayTest | undefined>(undefined);

/** Play-test settings that start as the app's config says, and that the HUD can change for the rest of the game. */
export function usePlayTest(): PlayTest {
  const { debug, skipResets, playerScale, motionGain } = useAppConfig();
  const initial = useMemo(
    () => ({ debug, skipResets, playerScale, motionGain }),
    [debug, skipResets, playerScale, motionGain],
  );
  const [state, setState] = useState({ settings: initial, resets: 0 });
  const change = useCallback(
    (changes: Partial<PlayTestSettings>) => setState((now) => ({ ...now, settings: { ...now.settings, ...changes } })),
    [],
  );
  const toggleDebug = useCallback(
    () => setState((now) => ({ ...now, settings: { ...now.settings, debug: !now.settings.debug } })),
    [],
  );
  const reset = useCallback(() => setState((now) => ({ settings: initial, resets: now.resets + 1 })), [initial]);
  return useMemo(() => ({ ...state, change, toggleDebug, reset }), [state, change, toggleDebug, reset]);
}
