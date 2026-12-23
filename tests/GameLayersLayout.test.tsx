import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps, ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveCameraChoice } from "../src/components/camera/CameraChoice";
import { cameraKeyOf, saveCalibration } from "../src/components/camera/FloorCalibration";
import type CharacterCamera from "../src/components/camera/CharacterCamera";
import type CharacterCanvas from "../src/components/camera/CharacterCanvas";
import type { PlayerFrame } from "../src/components/camera/PlayerMonitor";
import GameLayersLayout, { type GameLayers, type LayerNodes } from "../src/components/core/layout/GameLayersLayout";
import { SCENE_FADE_MS } from "../src/components/core/layout/useSceneTransition";
import type { AppConfig } from "../src/config/AppConfig";
import type { CameraRuleTarget } from "../src/components/core/layout/PlayerInteractionHook";
import { noKeyPoints } from "../src/vision/VisionTypes";
import { SMALL_GAME_ID, smallRepository } from "./data/SmallGame";
import GameProviders from "./helpers/GameProviders";
import { setReducedMotion } from "./helpers/motion";
import { FEET_DEFAULTS } from "../src/components/core/logic/AvatarModeUtils";

type CanvasProps = ComponentProps<typeof CharacterCanvas>;
type CameraProps = ComponentProps<typeof CharacterCamera>;

/** The props the layout gave the (mocked) camera and canvas. */
const received = vi.hoisted(() => ({ canvas: [] as CanvasProps[], camera: [] as CameraProps[] }));

/**
 * What the mocked camera does: `reportAspect` off leaves the layers waiting for a video shape,
 * and `fail` reports that the camera couldn't start.
 */
const settings = vi.hoisted(() => ({ reportAspect: true, fail: false }));

vi.mock("../src/components/camera/CharacterCanvas", () => ({
  default: (props: CanvasProps) => {
    received.canvas.push(props);
    return <canvas data-testid="canvas" ref={props.canvasRef} />;
  },
}));

// Reports a video shape and a stream straight away, as a real camera does once playing
vi.mock("../src/components/camera/CharacterCamera", async () => {
  const { useEffect } = await import("react");
  const { FakeMediaStream } = await import("./helpers/media");
  const MockCamera = (props: CameraProps) => {
    received.camera.push(props);
    const { onAspectChange, setStream, onError } = props;
    useEffect(() => {
      if (settings.fail) return onError();
      if (settings.reportAspect) onAspectChange(1.5);
      setStream(new FakeMediaStream());
    }, [onAspectChange, setStream, onError]);
    return null;
  };
  return { default: MockCamera };
});

beforeEach(() => {
  received.canvas.length = 0;
  received.camera.length = 0;
  settings.reportAspect = true;
  settings.fail = false;
});

afterEach(() => {
  vi.useRealTimers();
});

/** The scope the test layers' overview scene has, so camera rules can find its elements. */
const SCOPE = "overview:game-overview-stages";

/** Scene nodes in the interaction layer only. */
const inInteraction = (interaction: LayerNodes): GameLayers => ({ background: {}, interaction, overlay: {} });

const layers = inInteraction({
  overview: [
    <div key="o" data-scene-scope={SCOPE}>
      <span id="overview-thing" />
    </div>,
  ],
  challenges: [<span key="c" id="challenge-thing" />],
});

/** The layout under test, in the provider stack a game supplies. */
const layout = (props: Partial<ComponentProps<typeof GameLayersLayout>> = {}, config: Partial<AppConfig> = {}) => (
  <GameProviders repository={smallRepository} gameId={SMALL_GAME_ID} config={config}>
    <GameLayersLayout
      gameLayers={layers}
      avatar={{ mode: "mouse", fallback: undefined, preview: false, feet: FEET_DEFAULTS }}
      {...props}
    />
  </GameProviders>
);

/** Waits until the scene has finished changing, and is no longer busy. */
const settled = (container: HTMLElement) =>
  waitFor(() => expect(container.querySelector(".gameScene")).toHaveAttribute("aria-busy", "false"));

const renderLayout = (props: Partial<ComponentProps<typeof GameLayersLayout>> = {}, config: Partial<AppConfig> = {}) =>
  render(layout(props, config));

/** A player in an 8px mask whose only pixel is their left hand, at the given pixel; their feet are out of view. */
const playerWithHandAt = (x: number, y: number): PlayerFrame => {
  const width = 8;
  const height = 8;
  const mask = new Uint8Array(width * height);
  mask[y * width + x] = 1;
  return {
    id: 0,
    mask,
    keyPoints: { ...noKeyPoints(), leftHand: { x, y } },
    scale: 0,
    width,
    height,
    feet: null,
    position: null,
  };
};

/** A camera rule watching the overview's element for hands, ignoring covering (jsdom can't hit-test). */
const handRule = (overrides: Partial<CameraRuleTarget> = {}): CameraRuleTarget => ({
  scope: SCOPE,
  run: 1,
  ruleIndex: 0,
  selector: "#overview-thing",
  interactions: ["hand-enter"],
  threshold: 1,
  includeCovered: true,
  holdMs: 0,
  ...overrides,
});

/** What the layout reports when a hand touches the overview's element. */
const handOnThing = (container: HTMLElement) => ({
  scope: SCOPE,
  ruleIndex: 0,
  element: container.querySelector("#overview-thing"),
  player: 0,
  interaction: "hand-enter",
});

const stubRect = (element: Element, rect: DOMRect) => vi.spyOn(element, "getBoundingClientRect").mockReturnValue(rect);

describe("GameLayersLayout", () => {
  it("renders each scene into all three layers, back to front, overview then stage then challenges", () => {
    const nodes = (hint: string): LayerNodes => ({
      overview: [<i key="o">{`${hint} overview`}</i>],
      stage: [<i key="s">{`${hint} stage`}</i>],
      challenges: [<i key="c">{`${hint} challenge`}</i>],
    });
    const gameLayers = {
      background: nodes("background"),
      interaction: nodes("interaction"),
      overlay: nodes("overlay"),
    };
    const { container } = renderLayout({ gameLayers });
    const layers = [...container.querySelectorAll(".sceneLayer")];
    expect(layers.map((layer) => layer.id)).toEqual(["scene-background", "scene-interaction", "scene-overlay"]);
    for (const layer of layers) {
      const hint = layer.id.replace("scene-", "");
      expect([...layer.querySelectorAll("i")].map((item) => item.textContent)).toEqual([
        `${hint} overview`,
        `${hint} stage`,
        `${hint} challenge`,
      ]);
    }
  });

  it("shows the debug layer only when debugging", () => {
    const { container, unmount } = renderLayout({ debug: false });
    expect(container.querySelector("#debug-overlay-container")).toBeNull();
    unmount();
    expect(renderLayout({ debug: true }).container.querySelector("#debug-overlay-container")).not.toBeNull();
  });

  it("draws no camera or canvas layers when the camera is disabled", () => {
    const { container } = renderLayout();
    expect(container.querySelector("#character-camera-layer")).toBeNull();
    expect(screen.queryByTestId("canvas")).toBeNull();
  });

  it("draws the camera preview and the character canvas once the camera reports its aspect ratio", async () => {
    const { container } = renderLayout({
      avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
    });
    expect(await screen.findByTestId("canvas")).toBeInTheDocument();
    expect(container.querySelector("#character-camera-layer")).not.toBeNull();
  });

  it("fits the game viewport to the camera's aspect ratio, so the whole scene is in view", async () => {
    const { container, rerender } = renderLayout();
    const viewport = () => container.querySelector("#game-viewport");
    expect(viewport()).not.toBeNull();
    expect(viewport()).not.toHaveStyle({ aspectRatio: "1.5" });
    expect(viewport()?.querySelector("#overview-interaction-grid")).not.toBeNull();

    rerender(layout({ avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS } }));
    await screen.findByTestId("canvas");

    expect(viewport()).toHaveStyle({ aspectRatio: "1.5" });
    expect(viewport()?.querySelector("#overview-interaction-grid")).not.toBeNull();
  });

  it("tints the camera silhouette by body part when debugging", async () => {
    renderLayout({ avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS }, debug: true });
    await screen.findByTestId("canvas");
    expect(received.canvas.at(-1)?.maskType).toBe("colored");
  });

  it("doesn't re-render the game for each camera frame unless the debug overlay shows the players", async () => {
    renderLayout({ avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS }, debug: false });
    await screen.findByTestId("canvas");
    const canvas = received.canvas.at(-1)!;
    const renders = received.canvas.length;

    act(() => canvas.onPlayersChange?.([playerWithHandAt(1, 1)], 0));

    expect(received.canvas).toHaveLength(renders);
  });

  it("marks the players' body parts on the debug overlay when debugging", async () => {
    const { container } = renderLayout({
      avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
      debug: true,
    });
    await screen.findByTestId("canvas");
    act(() => received.canvas.at(-1)?.onPlayersChange?.([playerWithHandAt(1, 1)], 0));
    expect(container.querySelectorAll("#debug-overlay-container .floorMarker")).toHaveLength(1);
    expect(container.querySelector("#debug-overlay-container polygon")).toBeNull();
  });

  it("outlines the floor on the debug overlay in a 2.5D scene, with or without a camera", async () => {
    const { container } = renderLayout({ sceneMode: "2.5D", debug: true });
    expect(container.querySelector("#debug-overlay-container polygon")).not.toBeNull();
    expect(container.querySelectorAll("#debug-overlay-container .floorMarker")).toHaveLength(0);
  });

  it("hides the preview, but keeps the camera and canvas, when the preview is off", async () => {
    const { container } = renderLayout({
      avatar: { mode: "camera", fallback: "mouse", preview: false, feet: FEET_DEFAULTS },
    });
    expect(await screen.findByTestId("canvas")).toBeInTheDocument();
    expect(container.querySelector("#character-camera-layer")).toHaveStyle({ visibility: "hidden" });
  });

  it("clears a disabled camera's stream, so re-enabling starts a fresh one", async () => {
    const { container, rerender } = renderLayout({
      avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
    });
    await waitFor(() => expect(received.camera.at(-1)?.stream).toBeDefined());

    rerender(layout({ avatar: { mode: "mouse", fallback: undefined, preview: false, feet: FEET_DEFAULTS } }));
    const firstCameraAfterReEnable = received.camera.length;
    rerender(layout({ avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS } }));

    expect(received.camera[firstCameraAfterReEnable]?.stream).toBeUndefined();
    await settled(container);
  });

  it("keeps the scene layers hidden until the camera reports its aspect ratio", () => {
    settings.reportAspect = false;
    const { container } = renderLayout({
      avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
    });
    expect(container.querySelector("#overview-interaction-grid")).toBeNull();
    expect(screen.queryByTestId("canvas")).toBeNull();
  });
});

describe("GameLayersLayout in 2.5D scenes", () => {
  const CAMERA = { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS } as const;
  const ratioOf = (element: HTMLElement) => parseFloat(element.style.aspectRatio);
  const viewportOf = (container: HTMLElement) => container.querySelector<HTMLElement>("#game-viewport")!;
  const stackOf = (container: HTMLElement) => container.querySelector<HTMLElement>("#character-canvas-container")!;

  let screenSpy: { mockRestore: () => void } | undefined;
  afterEach(() => {
    localStorage.clear();
    screenSpy?.mockRestore();
    screenSpy = undefined;
  });

  /** Makes every element measure 300 × 100, a screen three times as wide as it is high. */
  const wideScreen = () => {
    screenSpy = vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 100));
  };
  const percentOf = (viewport: HTMLElement, name: string) => parseFloat(viewport.style.getPropertyValue(name));

  it("fills the screen, with the default floor's crop of the camera in a scene box, and the camera fitted to it", async () => {
    wideScreen();
    const { container } = renderLayout({ avatar: CAMERA, sceneMode: "2.5D" });
    await screen.findByTestId("canvas");
    const viewport = viewportOf(container);
    expect(viewport.style.aspectRatio).toBe("");
    expect(viewport).toHaveClass("floorScene");
    // The default floor spans 8–92% of a 1.5 camera image, down to 90%: a 1.4 box, centred on a 3:1 screen
    const width = 1.4 / 3;
    expect(percentOf(viewport, "--scene-width")).toBeCloseTo(100 * width, 2);
    expect(percentOf(viewport, "--scene-left")).toBeCloseTo((100 * (1 - width)) / 2, 2);
    expect(percentOf(viewport, "--scene-height")).toBeCloseTo(100, 2);
    const stack = stackOf(container).style;
    expect(parseFloat(stack.width)).toBeCloseTo((100 * width) / 0.84, 2);
    expect(parseFloat(stack.height)).toBeCloseTo(100 / 0.9, 2);
    expect(parseFloat(stack.left)).toBeCloseTo((100 * (1 - width)) / 2 - (100 * 0.08 * width) / 0.84, 2);
  });

  it("uses the chosen camera's calibration, and crops from the right of a mirrored image", async () => {
    saveCameraChoice({ deviceId: "rear", mirror: true });
    saveCalibration(cameraKeyOf({ deviceId: "rear" }), {
      backLeft: { x: 0.3, y: 0.4 },
      backRight: { x: 0.65, y: 0.5 },
      frontRight: { x: 0.97, y: 0.95 },
      frontLeft: { x: 0.12, y: 0.8 },
    });
    const { container } = renderLayout({ avatar: CAMERA, sceneMode: "2.5D" });
    await screen.findByTestId("canvas");
    expect(parseFloat(stackOf(container).style.left)).toBeCloseTo((-100 * 0.03) / 0.85, 4);
  });

  it("uses the default floor on a 4:3 image without a camera", () => {
    wideScreen();
    const { container } = renderLayout({ sceneMode: "2.5D" });
    expect(percentOf(viewportOf(container), "--scene-width")).toBeCloseTo((100 * (0.84 * 4)) / 3 / 0.9 / 3, 2);
  });

  it("leaves a 2D scene's camera uncropped", async () => {
    const { container } = renderLayout({ avatar: CAMERA, sceneMode: "2D" });
    await screen.findByTestId("canvas");
    expect(ratioOf(viewportOf(container))).toBe(1.5);
    expect(stackOf(container).style.width).toBe("");
  });

  it("reshapes, rather than fading, from a 2D scene's camera shape to a 2.5D scene filling the screen", async () => {
    setReducedMotion(false);
    const { container, rerender } = renderLayout({ avatar: CAMERA, sceneKey: "flat" });
    await screen.findByTestId("canvas");
    vi.useFakeTimers();
    const viewport = viewportOf(container);
    stubRect(viewport, new DOMRect(0, 0, 150, 100));
    stubRect(viewport.parentElement!, new DOMRect(0, 0, 300, 100));

    rerender(layout({ avatar: CAMERA, sceneMode: "2.5D", sceneKey: "floor" }));

    expect(viewport).toHaveClass("gameViewportReshaping");
    expect(viewport.style.getPropertyValue("--reshape-from")).toBe("1.5 / 1");
    expect(viewport.style.getPropertyValue("--reshape-to")).toBe("3 / 1");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(viewport).not.toHaveClass("gameViewportReshaping");
    expect(viewport.style.aspectRatio).toBe("");
    expect(stackOf(container).style.width).not.toBe("");
  });
});

describe("GameLayersLayout without a working camera", () => {
  it("shows the scene without the camera when it can't start", async () => {
    settings.fail = true;
    const { container } = renderLayout({
      avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
    });

    await waitFor(() => expect(container.querySelector("#overview-interaction-grid")).not.toBeNull());
    expect(container.querySelector("#character-camera-layer")).toBeNull();
    expect(screen.queryByTestId("canvas")).toBeNull();
  });

  it("never starts the camera when the player chose to play without it, using the fallback mode", async () => {
    const onPlayerInteraction = vi.fn();
    const footRule: CameraRuleTarget = {
      scope: SCOPE,
      run: 0,
      ruleIndex: 0,
      selector: "#overview-thing",
      interactions: ["foot-enter"],
      threshold: 1,
      includeCovered: true,
      holdMs: 0,
    };
    const { container } = renderLayout(
      {
        avatar: { mode: "camera", fallback: "mouse-feet", preview: true, feet: FEET_DEFAULTS },
        cameraRules: [footRule],
        onPlayerInteraction,
      },
      { noCamera: true },
    );
    await waitFor(() => expect(container.querySelector("#overview-thing")).not.toBeNull());
    expect(container.querySelector("#character-camera-layer")).toBeNull();
    expect(screen.queryByTestId("canvas")).toBeNull();
    stubRect(container.querySelector("#overview-thing")!, DOMRect.fromRect({ width: 10, height: 10 }));
    fireEvent.pointerMove(container.querySelector("#game-viewport")!, { clientX: 5, clientY: 5 });
    expect(onPlayerInteraction).toHaveBeenCalledWith(expect.objectContaining({ interaction: "foot-enter", player: 1 }));
    expect(container.querySelector<HTMLElement>(".mouse-feet-avatar")?.hidden).toBe(false);
  });

  it("draws no feet by mouse", () => {
    const { container } = renderLayout();
    fireEvent.pointerMove(container.querySelector("#game-viewport")!, { clientX: 5, clientY: 5 });
    expect(container.querySelector(".mouse-feet-avatar")).toBeNull();
  });

  it("switches to a mouse-feet fallback, so the pointer fires foot rules", async () => {
    settings.fail = true;
    const onPlayerInteraction = vi.fn();
    const footRule: CameraRuleTarget = {
      scope: SCOPE,
      run: 0,
      ruleIndex: 0,
      selector: "#overview-thing",
      interactions: ["foot-enter"],
      threshold: 1,
      includeCovered: true,
      holdMs: 0,
    };
    const { container } = renderLayout({
      avatar: { mode: "camera", fallback: "mouse-feet", preview: true, feet: FEET_DEFAULTS },
      cameraRules: [footRule],
      onPlayerInteraction,
    });
    await waitFor(() => expect(container.querySelector("#overview-thing")).not.toBeNull());
    stubRect(container.querySelector("#overview-thing")!, DOMRect.fromRect({ width: 10, height: 10 }));
    const viewport = container.querySelector("#game-viewport")!;
    fireEvent.pointerMove(viewport, { clientX: 50, clientY: 50 });
    fireEvent.pointerMove(viewport, { clientX: 5, clientY: 5 });
    expect(onPlayerInteraction).toHaveBeenCalledWith(expect.objectContaining({ interaction: "foot-enter", player: 1 }));
  });

  it("moves on to a camera scene, without the camera, when it can't start", async () => {
    setReducedMotion(true);
    settings.fail = true;
    const title = inInteraction({ overview: [<span key="t">title</span>] });
    const stages = inInteraction({ overview: [<span key="s">stages</span>] });
    const { container, rerender } = renderLayout({ gameLayers: title, sceneKey: "title" });

    rerender(
      layout({
        avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
        gameLayers: stages,
        sceneKey: "stages",
      }),
    );

    expect(screen.getByText("stages")).toBeInTheDocument();
    expect(screen.queryByText("title")).toBeNull();
    await settled(container);
  });
});

describe("GameLayersLayout scene transitions", () => {
  /** A single overview layer, labelled so tests can tell scenes apart. */
  const sceneLayers = (text: string) => inInteraction({ overview: [<span key={text}>{text}</span>] });

  /** The scene wrapper that fades the scene and camera layers together. */
  const sceneOf = (container: HTMLElement) => container.querySelector<HTMLElement>(".gameScene")!;

  it("covers the old scene, swaps to the new under the cover, then uncovers it", async () => {
    setReducedMotion(false);
    vi.useFakeTimers();
    const { container, rerender } = renderLayout({ gameLayers: sceneLayers("old scene"), sceneKey: "old" });
    const scene = () => sceneOf(container);
    const cover = () => container.querySelector(".sceneTransitionCover");

    rerender(layout({ gameLayers: sceneLayers("new scene"), sceneKey: "new" }));

    expect(screen.getByText("old scene")).toBeInTheDocument();
    expect(screen.queryByText("new scene")).toBeNull();
    expect(scene()).toHaveStyle({ pointerEvents: "none" });
    expect(scene()).toHaveAttribute("inert");
    expect(cover()).not.toBeNull();

    // jsdom can't animate, so the fade's halves take no time: the swap waits only for a frame
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });

    expect(screen.queryByText("old scene")).toBeNull();
    expect(screen.getByText("new scene")).toBeInTheDocument();
    expect(cover()).toBeNull();
    expect(scene().style.pointerEvents).toBe("");
    expect(scene()).not.toHaveAttribute("inert");
  });

  it("swaps scenes immediately when reduced motion is preferred", async () => {
    setReducedMotion(true);
    const { container, rerender } = renderLayout({ gameLayers: sceneLayers("old scene"), sceneKey: "old" });

    rerender(layout({ gameLayers: sceneLayers("new scene"), sceneKey: "new" }));

    expect(screen.getByText("new scene")).toBeInTheDocument();
    expect(screen.queryByText("old scene")).toBeNull();
    await settled(container);
  });

  it("updates content in the same scene without fading", () => {
    setReducedMotion(false);
    const { container, rerender } = renderLayout({ gameLayers: sceneLayers("before"), sceneKey: "same" });

    rerender(layout({ gameLayers: sceneLayers("after"), sceneKey: "same" }));

    expect(screen.getByText("after")).toBeInTheDocument();
    expect(screen.queryByText("before")).toBeNull();
    expect(sceneOf(container)).toHaveStyle({ opacity: "1" });
  });

  it("reshapes for the camera over two seconds, holding the old scene until the fade", async () => {
    setReducedMotion(false);
    vi.useFakeTimers();
    const { container, rerender } = renderLayout({ gameLayers: sceneLayers("title"), sceneKey: "title" });
    const viewport = container.querySelector<HTMLElement>("#game-viewport")!;
    stubRect(viewport, new DOMRect(0, 0, 100, 100));
    stubRect(viewport.parentElement!, new DOMRect(0, 0, 100, 100));

    rerender(
      layout({
        avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
        gameLayers: sceneLayers("overview"),
        sceneKey: "overview",
      }),
    );

    expect(viewport).toHaveClass("gameViewportReshaping");
    expect(viewport).toHaveStyle({ aspectRatio: "1.5" });
    expect(viewport.style.getPropertyValue("--reshape-from")).toBe("1 / 1");
    expect(viewport.style.getPropertyValue("--reshape-to")).toBe("1.5 / 1");
    expect(screen.getByText("title")).toBeInTheDocument();
    expect(screen.queryByText("overview")).toBeNull();
    expect(container.querySelector("#character-camera-layer")).toHaveStyle({ visibility: "hidden" });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(sceneOf(container)).toHaveStyle({ opacity: "0", pointerEvents: "none" });
    expect(screen.getByText("title")).toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(screen.queryByText("title")).toBeNull();
    expect(screen.getByText("overview")).toBeInTheDocument();
    expect(screen.getByTestId("canvas")).toBeInTheDocument();
    expect(viewport).not.toHaveClass("gameViewportReshaping");
    expect(viewport).toHaveStyle({ aspectRatio: "1.5" });
    expect(container.querySelector("#character-camera-layer")).toHaveStyle({ visibility: "visible" });
    expect(sceneOf(container)).toHaveStyle({ opacity: "1", pointerEvents: "none" });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });

    expect(sceneOf(container)).not.toHaveAttribute("inert");
  });

  it("reshapes back to the container when the camera turns off", async () => {
    setReducedMotion(false);
    vi.useFakeTimers();
    const { container, rerender } = renderLayout({
      avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
      gameLayers: sceneLayers("overview"),
      sceneKey: "overview",
    });
    const viewport = container.querySelector<HTMLElement>("#game-viewport")!;
    stubRect(viewport, new DOMRect(0, 0, 150, 100));
    stubRect(viewport.parentElement!, new DOMRect(0, 0, 100, 100));
    expect(viewport).toHaveStyle({ aspectRatio: "1.5" });

    rerender(
      layout({
        avatar: { mode: "mouse", fallback: undefined, preview: false, feet: FEET_DEFAULTS },
        gameLayers: sceneLayers("stage"),
        sceneKey: "stage",
      }),
    );

    expect(viewport).toHaveClass("gameViewportReshaping");
    expect(viewport).toHaveStyle({ aspectRatio: "1" });
    expect(viewport.style.getPropertyValue("--reshape-from")).toBe("1.5 / 1");
    expect(viewport.style.getPropertyValue("--reshape-to")).toBe("1 / 1");
    expect(screen.getByText("overview")).toBeInTheDocument();
    expect(received.camera.at(-1)?.stream).toBeDefined();
    expect(container.querySelector("#character-camera-layer")).toHaveStyle({ visibility: "visible" });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(sceneOf(container)).toHaveStyle({ opacity: "0" });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByText("stage")).toBeInTheDocument();
    expect(viewport).not.toHaveClass("gameViewportReshaping");
    expect(viewport.style.aspectRatio).toBe("");
    expect(sceneOf(container)).toHaveStyle({ opacity: "1" });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(sceneOf(container)).not.toHaveAttribute("inert");
  });

  it("keeps the old scene until the camera reports its shape", async () => {
    setReducedMotion(false);
    vi.useFakeTimers();
    settings.reportAspect = false;
    const { container, rerender } = renderLayout({ gameLayers: sceneLayers("title"), sceneKey: "title" });
    const viewport = container.querySelector<HTMLElement>("#game-viewport")!;
    stubRect(viewport, new DOMRect(0, 0, 100, 100));
    stubRect(viewport.parentElement!, new DOMRect(0, 0, 100, 100));

    rerender(
      layout({
        avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
        gameLayers: sceneLayers("overview"),
        sceneKey: "overview",
      }),
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });

    expect(screen.getByText("title")).toBeInTheDocument();
    expect(screen.queryByText("overview")).toBeNull();
    expect(viewport).not.toHaveClass("gameViewportReshaping");
    expect(viewport.style.aspectRatio).toBe("");

    act(() => received.camera.at(-1)!.onAspectChange!(1.5));
    expect(viewport).toHaveClass("gameViewportReshaping");
    expect(viewport).toHaveStyle({ aspectRatio: "1.5" });
    expect(viewport.style.getPropertyValue("--reshape-from")).toBe("1 / 1");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    expect(screen.getByText("overview")).toBeInTheDocument();
    expect(viewport).not.toHaveClass("gameViewportReshaping");
  });

  it("reshapes without fading when the scene stays the same", async () => {
    setReducedMotion(false);
    vi.useFakeTimers();
    const { container, rerender } = renderLayout({ gameLayers: sceneLayers("overview"), sceneKey: "overview" });
    const viewport = container.querySelector<HTMLElement>("#game-viewport")!;
    stubRect(viewport, new DOMRect(0, 0, 100, 100));
    stubRect(viewport.parentElement!, new DOMRect(0, 0, 100, 100));

    rerender(
      layout({
        avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
        gameLayers: sceneLayers("overview"),
        sceneKey: "overview",
      }),
    );
    expect(viewport).toHaveClass("gameViewportReshaping");
    expect(viewport.style.getPropertyValue("--reshape-from")).toBe("1 / 1");
    expect(viewport.style.getPropertyValue("--reshape-to")).toBe("1.5 / 1");

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(sceneOf(container)).toHaveStyle({ opacity: "1" });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(viewport).not.toHaveClass("gameViewportReshaping");
    expect(screen.getByText("overview")).toBeInTheDocument();
    expect(sceneOf(container)).not.toHaveAttribute("inert");
  });

  it("skips the reshape when reduced motion is preferred", async () => {
    setReducedMotion(true);
    const { container, rerender } = renderLayout({ gameLayers: sceneLayers("title"), sceneKey: "title" });
    const viewport = container.querySelector<HTMLElement>("#game-viewport")!;

    rerender(
      layout({
        avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
        gameLayers: sceneLayers("overview"),
        sceneKey: "overview",
      }),
    );

    expect(await screen.findByTestId("canvas")).toBeInTheDocument();
    expect(screen.getByText("overview")).toBeInTheDocument();
    expect(viewport).toHaveStyle({ aspectRatio: "1.5" });
    expect(viewport).not.toHaveClass("gameViewportReshaping");
  });
});

describe("GameLayersLayout camera interactions", () => {
  // These tests describe the mask's positions for a camera facing the player
  beforeEach(() => saveCameraChoice({ mirror: true }));
  afterEach(() => localStorage.clear());

  /** Renders the layout with the camera on and the given targets, and returns its canvas. */
  const renderWithCamera = async (
    props: Partial<ComponentProps<typeof GameLayersLayout>> = {},
    config: Partial<AppConfig> = {},
  ): Promise<{
    container: HTMLElement;
    canvas: HTMLCanvasElement;
    rerender: (ui: ReactElement) => void;
  }> => {
    const { container, rerender } = renderLayout(
      { avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS }, ...props },
      config,
    );
    await screen.findByTestId("canvas");
    return { container, canvas: container.querySelector("canvas")!, rerender };
  };

  /** Sends one camera frame to the layout. */
  const sendPlayers = (players: PlayerFrame[], timestamp = 1000) => {
    act(() => received.canvas.at(-1)!.onPlayersChange!(players, timestamp));
  };

  it("reports a camera interaction when a body part covers an element", async () => {
    const onPlayerInteraction = vi.fn();
    const { container, canvas } = await renderWithCamera({
      cameraRules: [handRule()],
      onPlayerInteraction,
    });
    stubRect(canvas, new DOMRect(0, 0, 100, 100));
    // The element covers the screen's left half, so the mask's right half, after mirroring
    stubRect(container.querySelector("#overview-thing")!, new DOMRect(0, 0, 50, 50));

    sendPlayers([playerWithHandAt(0, 7)], 900); // outside the element, so the hand then moves in
    sendPlayers([playerWithHandAt(6, 1)]);

    expect(onPlayerInteraction).toHaveBeenCalledExactlyOnceWith(handOnThing(container));
  });

  it("fires a near rule by how close the silhouette comes, as a % of the scene's width", async () => {
    const onPlayerInteraction = vi.fn();
    const { container, canvas } = await renderWithCamera({
      cameraRules: [handRule({ interactions: ["near-enter"], within: 25, includeCovered: true })],
      onPlayerInteraction,
    });
    stubRect(canvas, new DOMRect(0, 0, 100, 100));
    stubRect(container.querySelector(".gameViewport")!, new DOMRect(0, 0, 100, 100));
    stubRect(container.querySelector("#overview-thing")!, new DOMRect(40, 40, 20, 20));
    sendPlayers([playerWithHandAt(9, 0)], 900); // over 25% from the middle, in the corner of a 10 by 10 mask
    expect(onPlayerInteraction).not.toHaveBeenCalled();
    sendPlayers([playerWithHandAt(6, 4)], 1000);
    expect(onPlayerInteraction).toHaveBeenCalledExactlyOnceWith({
      ...handOnThing(container),
      interaction: "near-enter",
    });
  });

  it("fires a jump anywhere with no element", async () => {
    const onPlayerInteraction = vi.fn();
    await renderWithCamera({
      cameraRules: [handRule({ interactions: ["jump"], selector: undefined })],
      onPlayerInteraction,
    });
    const atHeight = (y: number): PlayerFrame => ({
      ...playerWithHandAt(1, y),
      keyPoints: { ...noKeyPoints(), headTop: { x: 1, y: y - 5 } },
      feet: { absolute: { x: 1, y }, percent: { x: 10, y: y * 10 } },
    });
    let timestamp = 1000;
    for (const y of [9, 9, 9, 5, 5, 9, 9, 9]) sendPlayers([atHeight(y)], (timestamp += 100));
    expect(onPlayerInteraction).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ element: null, interaction: "jump", scope: SCOPE, ruleIndex: 0 }),
    );
  });

  it("enters an element a player is already over again after its scene resets, without an exit", async () => {
    const onPlayerInteraction = vi.fn();
    const rules = [handRule({ interactions: ["hand-enter", "hand-exit"] })];
    const { container, canvas, rerender } = await renderWithCamera({ cameraRules: rules, onPlayerInteraction });
    stubRect(canvas, new DOMRect(0, 0, 100, 100));
    stubRect(container.querySelector("#overview-thing")!, new DOMRect(0, 0, 50, 50));
    sendPlayers([playerWithHandAt(0, 7)], 900);
    sendPlayers([playerWithHandAt(6, 1)], 1000);
    expect(onPlayerInteraction).toHaveBeenCalledTimes(1);

    rerender(
      layout({
        avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
        cameraRules: [{ ...rules[0], run: 2 }],
        onPlayerInteraction,
      }),
    );
    sendPlayers([playerWithHandAt(6, 1)], 1100);
    sendPlayers([playerWithHandAt(6, 1)], 1200);
    expect(onPlayerInteraction.mock.calls.map(([event]) => event.interaction)).toEqual(["hand-enter", "hand-enter"]);
  });

  it("reports the interaction on the same side of the mask when the camera isn't mirrored", async () => {
    saveCameraChoice({ mirror: false });
    const onPlayerInteraction = vi.fn();
    const { container, canvas } = await renderWithCamera({
      cameraRules: [handRule()],
      onPlayerInteraction,
    });
    stubRect(canvas, new DOMRect(0, 0, 100, 100));
    stubRect(container.querySelector("#overview-thing")!, new DOMRect(0, 0, 50, 50));

    sendPlayers([playerWithHandAt(6, 7)], 900);
    sendPlayers([playerWithHandAt(0, 1)]);

    expect(onPlayerInteraction).toHaveBeenCalledExactlyOnceWith(handOnThing(container));
  });

  it("flips the silhouette and preview when the camera is mirrored", async () => {
    await renderWithCamera();
    expect(received.canvas.at(-1)?.style?.transform).toBe("scaleX(-1)");
    expect(received.camera.at(-1)?.mirror).toBe(true);
  });

  it("doesn't flip the silhouette or preview when the camera isn't mirrored", async () => {
    saveCameraChoice({ mirror: false });
    await renderWithCamera();
    expect(received.canvas.at(-1)?.style?.transform).toBeUndefined();
    expect(received.camera.at(-1)?.mirror).toBe(false);
  });

  it("waits for the configured number of frames before reporting an interaction", async () => {
    const onPlayerInteraction = vi.fn();
    const { container, canvas } = await renderWithCamera(
      { cameraRules: [handRule()], onPlayerInteraction },
      { visionSmoothing: true, visionStableFrames: 2 },
    );
    stubRect(canvas, new DOMRect(0, 0, 100, 100));
    stubRect(container.querySelector("#overview-thing")!, new DOMRect(0, 0, 50, 50));

    sendPlayers([playerWithHandAt(0, 7)], 900);
    sendPlayers([playerWithHandAt(6, 1)]);
    expect(onPlayerInteraction).not.toHaveBeenCalled(); // one frame could be a flicker

    sendPlayers([playerWithHandAt(6, 1)], 1100);
    expect(onPlayerInteraction).toHaveBeenCalledExactlyOnceWith(handOnThing(container));
  });

  it("enters for a hand that is already inside the element when the camera starts, once", async () => {
    const onPlayerInteraction = vi.fn();
    const { container, canvas } = await renderWithCamera({
      cameraRules: [handRule()],
      onPlayerInteraction,
    });
    stubRect(canvas, new DOMRect(0, 0, 100, 100));
    stubRect(container.querySelector("#overview-thing")!, new DOMRect(0, 0, 50, 50));

    sendPlayers([playerWithHandAt(6, 1)]);
    sendPlayers([playerWithHandAt(6, 1)], 1100);

    expect(onPlayerInteraction).toHaveBeenCalledOnce();
  });

  it("reports nothing when the target's element is not in the document", async () => {
    const onPlayerInteraction = vi.fn();
    const { container, canvas } = await renderWithCamera({
      cameraRules: [handRule({ selector: "#not-on-screen" })],
      onPlayerInteraction,
    });
    stubRect(canvas, new DOMRect(0, 0, 100, 100));

    sendPlayers([playerWithHandAt(1, 1)]);

    expect(onPlayerInteraction).not.toHaveBeenCalled();
    expect(container.querySelector("#not-on-screen")).toBeNull();
  });

  it("fires again when a player leaves and comes back", async () => {
    const onPlayerInteraction = vi.fn();
    const { container, canvas } = await renderWithCamera({
      cameraRules: [handRule()],
      onPlayerInteraction,
    });
    stubRect(canvas, new DOMRect(0, 0, 100, 100));
    stubRect(container.querySelector("#overview-thing")!, new DOMRect(0, 0, 50, 50));

    sendPlayers([playerWithHandAt(0, 7)], 900);
    sendPlayers([playerWithHandAt(6, 1)]);
    sendPlayers([], 1100); // the player is gone, so the monitor is dropped
    sendPlayers([playerWithHandAt(0, 7)], 1200);
    sendPlayers([playerWithHandAt(6, 1)], 1300);

    expect(onPlayerInteraction).toHaveBeenCalledTimes(2);
  });

  it("fires the exits of a player who has gone, but not when interactions pause", async () => {
    setReducedMotion(false); // so a scene change fades, pausing interactions
    const onPlayerInteraction = vi.fn();
    const inOut = handRule({ interactions: ["hand-enter", "hand-exit"] });
    const { container, canvas, rerender } = await renderWithCamera({ cameraRules: [inOut], onPlayerInteraction });
    stubRect(canvas, new DOMRect(0, 0, 100, 100));
    stubRect(container.querySelector("#overview-thing")!, new DOMRect(0, 0, 50, 50));
    const exited = { ...handOnThing(container), interaction: "hand-exit" };

    sendPlayers([playerWithHandAt(0, 7)], 900);
    sendPlayers([playerWithHandAt(6, 1)]);
    sendPlayers([], 1100);
    expect(onPlayerInteraction).toHaveBeenLastCalledWith(exited);

    // In again, then the scene changes: interactions pause, and the hand hasn't left anything
    sendPlayers([playerWithHandAt(0, 7)], 1200);
    sendPlayers([playerWithHandAt(6, 1)], 1300);
    onPlayerInteraction.mockClear();
    const avatar = { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS } as const;
    vi.useFakeTimers();
    rerender(layout({ avatar, cameraRules: [inOut], onPlayerInteraction, sceneKey: "next" }));
    sendPlayers([], 1400);
    expect(onPlayerInteraction).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(2 * SCENE_FADE_MS)); // the fade out and back in
    expect(container.querySelector(".gameScene")).toHaveAttribute("aria-busy", "false");
  });

  it("never fires for a held player, and keeps their monitor until they are found again", async () => {
    const onPlayerInteraction = vi.fn();
    const { container, canvas } = await renderWithCamera({ cameraRules: [handRule()], onPlayerInteraction });
    stubRect(canvas, new DOMRect(0, 0, 100, 100));
    stubRect(container.querySelector("#overview-thing")!, new DOMRect(0, 0, 50, 50));

    sendPlayers([playerWithHandAt(0, 7)], 900);
    sendPlayers([{ ...playerWithHandAt(6, 1), held: { opacity: 1 } }]); // where they last were, not where they are
    expect(onPlayerInteraction).not.toHaveBeenCalled();

    // Found again with the hand inside: the monitor that saw it outside reports it moving in
    sendPlayers([playerWithHandAt(6, 1)], 1100);
    expect(onPlayerInteraction).toHaveBeenCalledExactlyOnceWith(handOnThing(container));
  });

  it("maps element bounds using the canvas's position on the page", async () => {
    const onPlayerInteraction = vi.fn();
    const { container, canvas } = await renderWithCamera({
      cameraRules: [handRule()],
      onPlayerInteraction,
    });
    // The canvas sits away from the origin; the element covers its top-left quarter
    stubRect(canvas, new DOMRect(100, 100, 100, 100));
    stubRect(container.querySelector("#overview-thing")!, new DOMRect(100, 100, 50, 50));

    sendPlayers([playerWithHandAt(0, 7)], 900);
    sendPlayers([playerWithHandAt(6, 1)]);
    expect(onPlayerInteraction).toHaveBeenCalledOnce();

    // The same hand lower down is outside the element, so it does not fire
    sendPlayers([playerWithHandAt(6, 6)], 1100);
    expect(onPlayerInteraction).toHaveBeenCalledOnce();
  });

  it("ignores camera interactions while a scene change is fading", async () => {
    setReducedMotion(false);
    const onPlayerInteraction = vi.fn();
    const props = { cameraRules: [handRule()], onPlayerInteraction, sceneKey: "old" };
    const { container, canvas, rerender } = await renderWithCamera(props);
    stubRect(canvas, new DOMRect(0, 0, 100, 100));
    stubRect(container.querySelector("#overview-thing")!, new DOMRect(0, 0, 50, 50));

    vi.useFakeTimers();
    rerender(
      layout({
        avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
        ...props,
        sceneKey: "new",
      }),
    );

    sendPlayers([playerWithHandAt(6, 1)], 1000);
    expect(onPlayerInteraction).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });

    sendPlayers([playerWithHandAt(0, 7)], 1100);
    sendPlayers([playerWithHandAt(6, 1)], 1200);
    expect(onPlayerInteraction).toHaveBeenCalledExactlyOnceWith(handOnThing(container));
  });
});

describe("GameLayersLayout camera rules", () => {
  // These tests describe the mask's positions for a camera facing the player
  beforeEach(() => saveCameraChoice({ mirror: true }));
  afterEach(() => localStorage.clear());

  /** What `document.elementFromPoint` returns; jsdom has no layout, so the tests decide what is on top. */
  let topmost: Element | null = null;
  beforeEach(() => {
    topmost = null;
    Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => topmost });
  });
  afterEach(() => {
    Reflect.deleteProperty(document, "elementFromPoint");
    Reflect.deleteProperty(document, "elementsFromPoint");
  });

  /** Balloons, two with no id, in the overview scene, and a cover over them. */
  const balloons = (count = 2) =>
    inInteraction({
      overview: [
        <div key="o" data-scene-scope={SCOPE}>
          {Array.from({ length: count }, (_, i) => (
            <span key={i} className="balloon" data-n={i} />
          ))}
          <span id="cover" />
        </div>,
      ],
    });

  const renderRules = async (cameraRules: CameraRuleTarget[], gameLayers = balloons()) => {
    const onPlayerInteraction = vi.fn();
    const view = renderLayout({
      avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
      cameraRules,
      onPlayerInteraction,
      gameLayers,
    });
    await screen.findByTestId("canvas");
    stubRect(view.container.querySelector("canvas")!, new DOMRect(0, 0, 100, 100));
    const stubAll = () =>
      view.container.querySelectorAll(".balloon").forEach((el) => stubRect(el, new DOMRect(0, 0, 50, 50)));
    stubAll();
    return { ...view, onPlayerInteraction, stubAll };
  };
  const send = (players: PlayerFrame[], timestamp: number) =>
    act(() => received.canvas.at(-1)!.onPlayersChange!(players, timestamp));
  /** A hand moving from outside the balloons onto them. */
  const handIn = (from = 900) => {
    send([playerWithHandAt(0, 7)], from);
    send([playerWithHandAt(6, 1)], from + 100);
  };
  const balloonRule = (overrides: Partial<CameraRuleTarget> = {}) =>
    handRule({ selector: ".balloon", includeCovered: false, ...overrides });

  it("fires for every element a class selector matches, including those without an id", async () => {
    const { container, onPlayerInteraction } = await renderRules([balloonRule({ includeCovered: true })]);
    handIn();
    expect(onPlayerInteraction.mock.calls.map(([event]) => event.element)).toEqual(
      Array.from(container.querySelectorAll(".balloon")),
    );
  });

  it("keeps an element's key across frames, so a hand that stays doesn't fire again", async () => {
    const { onPlayerInteraction } = await renderRules([balloonRule({ includeCovered: true })], balloons(1));
    handIn();
    send([playerWithHandAt(6, 1)], 1100);
    send([playerWithHandAt(6, 1)], 1200);
    expect(onPlayerInteraction).toHaveBeenCalledOnce();
  });

  it("counts an element added after the first frame, or one replaced, as new", async () => {
    const { container, onPlayerInteraction, rerender, stubAll } = await renderRules(
      [balloonRule({ includeCovered: true })],
      balloons(0),
    );
    send([playerWithHandAt(6, 1)], 900);
    rerender(
      layout({
        avatar: { mode: "camera", fallback: "mouse", preview: true, feet: FEET_DEFAULTS },
        cameraRules: [balloonRule({ includeCovered: true })],
        onPlayerInteraction,
        gameLayers: balloons(1),
      }),
    );
    stubAll();
    send([playerWithHandAt(6, 1)], 1000);
    expect(onPlayerInteraction).toHaveBeenCalledOnce();

    const first = container.querySelector(".balloon")!;
    first.replaceWith(first.cloneNode());
    stubAll();
    send([playerWithHandAt(6, 1)], 1100);
    expect(onPlayerInteraction).toHaveBeenCalledTimes(2);
  });

  it("ignores an element that something else covers, as a click would", async () => {
    const { container, onPlayerInteraction } = await renderRules([balloonRule()], balloons(1));
    topmost = container.querySelector("#cover");
    handIn();
    expect(onPlayerInteraction).not.toHaveBeenCalled();
  });

  it("fires for an element on top, or with something inside it on top", async () => {
    const { container, onPlayerInteraction } = await renderRules([balloonRule()], balloons(1));
    const balloon = container.querySelector(".balloon")!;
    const inner = balloon.appendChild(document.createElement("b"));
    topmost = inner;
    handIn();
    expect(onPlayerInteraction).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ element: balloon }));
  });

  it("sees a floor area through what's drawn over it, where the hand is on its shape", async () => {
    const area = inInteraction({
      overview: [
        <div key="o" data-scene-scope={SCOPE}>
          <span className="balloon" data-floor-area="0 0 50 50" />
          <span id="cover" />
        </div>,
      ],
    });
    const { container, onPlayerInteraction } = await renderRules([balloonRule()], area);
    topmost = container.querySelector("#cover");
    let under: Element[] = [topmost!];
    Object.defineProperty(document, "elementsFromPoint", { configurable: true, value: () => under });
    handIn();
    expect(onPlayerInteraction).not.toHaveBeenCalled();
    under = [topmost!, container.querySelector(".balloon")!];
    handIn(1100);
    expect(onPlayerInteraction).toHaveBeenCalledOnce();
  });

  it("ignores covering for a rule with includeCovered", async () => {
    const { container, onPlayerInteraction } = await renderRules([balloonRule({ includeCovered: true })], balloons(1));
    topmost = container.querySelector("#cover");
    handIn();
    expect(onPlayerInteraction).toHaveBeenCalledOnce();
  });

  it("only looks in the rule's own scene", async () => {
    const { onPlayerInteraction } = await renderRules([
      balloonRule({ includeCovered: true, scope: "stage:s1:shared" }),
    ]);
    handIn();
    expect(onPlayerInteraction).not.toHaveBeenCalled();
  });
});
