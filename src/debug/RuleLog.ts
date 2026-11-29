/**
 * Logs the rules the game fires while a debug recording runs, so the recording shows what the game did as well as
 * what it saw (camera session 2, G10). The rules log themselves in the session, purely; these hooks switch that on
 * and hand the log to the recorder.
 */
import _ from "lodash";
import { useCallback, useContext, useEffect, useRef, useSyncExternalStore, type RefObject } from "react";
import type { FiredRule } from "../entities/state/GameState";
import { RecorderContext } from "./RecorderContext";

/** Whether the game's recorder is recording now, as a ref, so rules read it as they fire without re-rendering. */
export const useLoggingRules = (): RefObject<boolean> => {
  const recorder = useContext(RecorderContext);
  const subscribe = useCallback(
    (listener: () => void) => recorder?.subscribe(listener) ?? (() => undefined),
    [recorder],
  );
  const recording = useSyncExternalStore(subscribe, () => recorder?.state === "recording");
  const logging = useRef(recording);
  useEffect(() => {
    logging.current = recording;
  }, [recording]);
  return logging;
};

/** Hands the recorder each rule logged since the last it had, as the session's log grows. */
export const useForwardFiredRules = (fired: FiredRule[]): void => {
  const recorder = useContext(RecorderContext);
  const lastSeq = useRef(0);
  useEffect(() => {
    const fresh = fired.filter(({ seq }) => seq > lastSeq.current);
    if (fresh.length === 0) return;
    lastSeq.current = fresh[fresh.length - 1].seq;
    recorder?.addRules(fresh.map((rule) => _.omit(rule, "seq")));
  }, [fired, recorder]);
};
