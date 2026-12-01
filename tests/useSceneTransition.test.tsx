import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_TRANSITION } from "../src/components/core/layout/SceneTransitions";
import useSceneTransition, {
  LOADING_BAR_DELAY_MS,
  SCENE_FADE_MS,
} from "../src/components/core/layout/useSceneTransition";

/** The hook's options for a scene, with the given layers and key. */
const options = (layers: string, sceneKey = "scene-a", ready = true) => ({
  layers,
  sceneKey,
  ready,
  camera: { enabled: false, preview: false },
  sceneMode: "2D" as const,
  shape: "fill" as const,
  reducedMotion: false,
  measureViewport: () => 1.5,
  measureContainer: () => 1.5,
  transition: DEFAULT_TRANSITION,
  viewportRef: { current: null },
});

describe("useSceneTransition", () => {
  it("renders a content update within the shown scene in the same render, not a commit later", () => {
    // Each render's [asked for, shown]: effects run within the test's act, so a lag only shows render by render
    const renders: [string, string][] = [];
    const { rerender } = renderHook(
      (props: ReturnType<typeof options>) => {
        const shown = useSceneTransition(props);
        renders.push([props.layers, shown.layers]);
        return shown;
      },
      { initialProps: options("first") },
    );
    rerender(options("second"));
    expect(renders.filter(([asked]) => asked === "second").map(([, shown]) => shown)).not.toContain("first");
  });

  it("keeps showing the old scene while a change of scene fades, rather than passing it straight through", () => {
    const { result, rerender } = renderHook((props: ReturnType<typeof options>) => useSceneTransition(props), {
      initialProps: options("first"),
    });
    rerender(options("other", "scene-b"));
    expect(result.current.layers).toBe("first");
  });

  describe("waiting for a scene's resources", () => {
    afterEach(() => vi.useRealTimers());

    /** Renders the hook on scene a, then asks for scene b, whose resources are `ready` or not. */
    const changeTo = (ready: boolean) => {
      vi.useFakeTimers();
      const hook = renderHook((props: ReturnType<typeof options>) => useSceneTransition(props), {
        initialProps: options("first"),
      });
      hook.rerender(options("other", "scene-b", ready));
      return hook;
    };
    const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

    it("keeps the old scene in full view, with a loading bar after a moment, until they are in", async () => {
      const { result, rerender } = changeTo(false);
      await advance(LOADING_BAR_DELAY_MS + 200);
      expect(result.current).toMatchObject({ layers: "first", opacity: 1, loading: true, transitioning: true });

      // Told at once, with no poll to wait for
      rerender(options("other", "scene-b", true));
      await advance(0);
      expect(result.current.loading).toBe(false);
      await advance(SCENE_FADE_MS * 2);
      expect(result.current).toMatchObject({ layers: "other", opacity: 1, transitioning: false });
    });

    it("changes without a loading bar when they are already in", async () => {
      const { result } = changeTo(true);
      await advance(SCENE_FADE_MS / 2);
      expect(result.current).toMatchObject({ layers: "first", loading: false, transitioning: true });
      await advance(SCENE_FADE_MS * 2);
      expect(result.current.layers).toBe("other");
    });
  });
});
