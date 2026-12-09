import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useQrScanning, useTypedCodes, type SceneQr } from "../src/components/core/layout/QrScanning";

/** A typed code at the scene's top left. */
const typed = (id: number, text: string): SceneQr => ({
  id,
  text,
  corners: [
    { x: 0, y: 0 },
    { x: 10, y: 0 },
    { x: 10, y: 10 },
    { x: 0, y: 10 },
  ],
});

/** Reads with no camera, giving these typed codes. */
const reading = (simulated: SceneQr[], scanning = true) => ({
  scanning,
  camera: false,
  holdMs: 1000,
  simulated,
  floor: undefined,
  mirrored: false,
});

describe("typed QR codes", () => {
  it("are given without a camera as they change, and none as scanning stops", () => {
    const onCodes = vi.fn();
    const [door, lamp] = [typed(-1, "door"), typed(-2, "lamp")];
    const { rerender, result } = renderHook((options) => useQrScanning(null, { ...options, onCodes }), {
      initialProps: reading([door]),
    });
    expect(onCodes).toHaveBeenLastCalledWith([door], expect.any(Number));
    rerender(reading([door, lamp]));
    expect(result.current.current).toEqual([door, lamp]);
    rerender(reading([lamp]));
    expect(onCodes).toHaveBeenLastCalledWith([lamp], expect.any(Number));
    rerender(reading([lamp], false));
    expect(onCodes).toHaveBeenLastCalledWith([], expect.any(Number));
    expect(result.current.current).toEqual([]);
  });

  it("are cleared as scanning stops, and go to player 1's place only in a camera scene", () => {
    const playerAt = () => ({ x: 30, y: 40 });
    const { result, rerender } = renderHook(
      ({ scanning, camera }) => useTypedCodes({ scanning, playerAt }, camera, undefined),
      { initialProps: { scanning: true, camera: true } },
    );
    expect(result.current.playerAt?.()).toEqual({ x: 30, y: 40 });
    act(() => result.current.onSimulated([typed(-1, "door")]));
    rerender({ scanning: true, camera: false });
    expect(result.current.playerAt).toBeUndefined();
    expect(result.current.simulated).toHaveLength(1);
    rerender({ scanning: false, camera: false });
    expect(result.current.simulated).toEqual([]);
  });
});
