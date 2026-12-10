import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { usePhotosensitive, useSafeMotion } from "../src/components/core/Photosensitivity";
import { SAFE_STEP_MS, safeSequence } from "../src/components/core/effects/ItemEffects";
import { DEFAULT_TRANSITION, safeTransition } from "../src/components/core/layout/SceneTransitions";

const KEY = "footsteps:photosensitive";

/** Makes the browser report whether it prefers reduced motion. */
const preferReducedMotion = (reduced: boolean) => {
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    matches: reduced,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(() => false),
  }));
};

beforeEach(() => {
  localStorage.clear();
  preferReducedMotion(false);
});

afterEach(() => vi.restoreAllMocks());

describe("usePhotosensitive", () => {
  it("starts off, and persists the flag as it is toggled", () => {
    const { result } = renderHook(() => usePhotosensitive());
    expect(result.current[0]).toBe(false);

    act(() => result.current[1](true));
    expect(result.current[0]).toBe(true);
    expect(localStorage.getItem(KEY)).toBe("true");

    act(() => result.current[1](false));
    expect(result.current[0]).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("reads a saved flag", () => {
    localStorage.setItem(KEY, "true");
    expect(renderHook(() => usePhotosensitive()).result.current[0]).toBe(true);
  });

  it("updates every component using it at once", () => {
    const first = renderHook(() => usePhotosensitive());
    const second = renderHook(() => usePhotosensitive());
    act(() => first.result.current[1](true));
    expect(second.result.current[0]).toBe(true);
  });

  it("follows a change made in another tab", () => {
    const { result } = renderHook(() => usePhotosensitive());
    act(() => {
      localStorage.setItem(KEY, "true");
      window.dispatchEvent(new StorageEvent("storage", { key: KEY }));
    });
    expect(result.current[0]).toBe(true);
  });
});

describe("useSafeMotion", () => {
  it("is off with neither the flag nor the preference", () => {
    expect(renderHook(() => useSafeMotion()).result.current).toBe(false);
  });

  it("is on from the flag alone", () => {
    localStorage.setItem(KEY, "true");
    expect(renderHook(() => useSafeMotion()).result.current).toBe(true);
  });

  it("is on from the browser's preference alone", () => {
    preferReducedMotion(true);
    expect(renderHook(() => useSafeMotion()).result.current).toBe(true);
  });
});

describe("safeSequence", () => {
  it("stretches fast steps, including those with no length given, and leaves slow ones", () => {
    const stretched = safeSequence([{ filter: "invert(1)", durationMs: 50 }, { filter: "none" }, { durationMs: 900 }]);
    expect(stretched.map(({ durationMs }) => durationMs)).toEqual([SAFE_STEP_MS, 1000, 900]);
    expect(stretched[0].filter).toBe("invert(1)");
  });
});

describe("safeTransition", () => {
  it("turns static into a fade, and slows a quick transition", () => {
    const safe = safeTransition({ ...DEFAULT_TRANSITION, type: "static-direct", durationMs: 100 });
    expect(safe.type).toBe("fade-direct");
    expect(safe.durationMs).toBeGreaterThanOrEqual(2 * SAFE_STEP_MS);
    expect(safeTransition({ ...DEFAULT_TRANSITION, type: "static" }).type).toBe("fade");
  });

  it("keeps other types and long durations", () => {
    const slide = { ...DEFAULT_TRANSITION, type: "slide" as const, durationMs: 3000 };
    expect(safeTransition(slide)).toEqual(slide);
  });
});
