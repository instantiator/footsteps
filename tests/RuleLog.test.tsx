import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_APP_CONFIG } from "../src/config/AppConfig";
import { Recorder } from "../src/debug/Recorder";
import { RecorderContext } from "../src/debug/RecorderContext";
import { useForwardFiredRules, useLoggingRules } from "../src/debug/RuleLog";
import type { FiredRule } from "../src/entities/state/GameState";
import { FakeVideo } from "./data/FakeVideo";

const fired = (seq: number): FiredRule => ({ seq, scope: "s", ruleIndex: seq, on: { start: true } });

const withRecorder = (recorder: Recorder) =>
  function Wrapper({ children }: { children: ReactNode }) {
    return <RecorderContext.Provider value={recorder}>{children}</RecorderContext.Provider>;
  };

describe("rule logging for the recorder", () => {
  it("logs only while recording", () => {
    const recorder = new Recorder({ maxMs: 60_000 });
    const { result } = renderHook(() => useLoggingRules(), { wrapper: withRecorder(recorder) });
    expect(result.current.current).toBe(false);
    act(() => recorder.start(new FakeVideo(), { config: DEFAULT_APP_CONFIG }));
    expect(result.current.current).toBe(true);
    act(() => recorder.discard());
    expect(result.current.current).toBe(false);
  });

  it("hands the recorder each rule once, as the log grows and drops old entries", () => {
    const recorder = new Recorder({ maxMs: 60_000 });
    const addRules = vi.spyOn(recorder, "addRules");
    const { rerender } = renderHook(({ log }) => useForwardFiredRules(log), {
      wrapper: withRecorder(recorder),
      initialProps: { log: [fired(1), fired(2)] },
    });
    rerender({ log: [fired(2), fired(3)] });
    rerender({ log: [fired(2), fired(3)] });
    expect(addRules.mock.calls.map(([rules]) => rules.map(({ ruleIndex }) => ruleIndex))).toEqual([[1, 2], [3]]);
  });
});
