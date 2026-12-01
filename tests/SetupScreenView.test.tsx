import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_SETUP_CONSTANTS,
  DEFAULT_SETUP_INPUTS,
  planSetup,
  type SetupInputs,
} from "../src/components/setup/SetupCalculations";
import { sceneBox } from "../src/components/camera/FloorGeometry";
import { saveCameraChoice } from "../src/components/camera/CameraChoice";
import { sceneCrop, screenScene } from "../src/components/setup/SetupProjection";
import SetupScreenView from "../src/components/setup/SetupScreenView";
import type { GameSceneMode } from "../src/entities/data/scenes/GameSceneData";

const draw = (inputs: SetupInputs, constants = DEFAULT_SETUP_CONSTANTS, view: GameSceneMode = "2D") =>
  render(
    <SetupScreenView
      plan={planSetup(inputs, constants)}
      inputs={inputs}
      constants={constants}
      view={view}
      onView={() => {}}
    />,
  );

describe("SetupScreenView", () => {
  it("draws the room, the game floor, the players and the clear edge inside the screen", () => {
    draw(DEFAULT_SETUP_INPUTS);
    expect(document.querySelector(".setup-screen-floor")).not.toBeNull();
    expect(document.querySelectorAll(".setup-screen-room").length).toBeGreaterThan(0);
    expect(document.querySelectorAll(".setup-screen-player")).toHaveLength(2);
    expect(document.querySelector(".setup-screen-clear")).not.toBeNull();
    expect(screen.getByText(/On a 1\.22 m × 0\.68 m screen/)).toBeInTheDocument();
  });

  it("sizes the screen from the assumptions", () => {
    draw(DEFAULT_SETUP_INPUTS, { ...DEFAULT_SETUP_CONSTANTS, screenWidth: 1.6, screenHeight: 0.9 });
    const viewBox = document.querySelector(".setup-screen-view svg")?.getAttribute("viewBox")?.split(" ").map(Number);
    [-0.02, -0.02, 1.64, 0.94].forEach((value, i) => expect(viewBox?.[i]).toBeCloseTo(value));
  });

  it("clips the picture with a reference that resolves", () => {
    draw(DEFAULT_SETUP_INPUTS);
    const reference = document.querySelector(".setup-screen-view g[clip-path]")?.getAttribute("clip-path") ?? "";
    const id = /^url\(#([\w-]+)\)$/.exec(reference)?.[1];
    expect(id && document.getElementById(id)?.tagName.toLowerCase()).toBe("clippath");
  });

  describe("as a 2.5D game shows it", () => {
    const plan = planSetup(DEFAULT_SETUP_INPUTS);
    const scene = screenScene(plan, DEFAULT_SETUP_INPUTS, DEFAULT_SETUP_CONSTANTS);
    const { screenWidth, screenHeight } = DEFAULT_SETUP_CONSTANTS;

    it("crops the picture to the floor's width and depth, and fills the scene box with it", () => {
      const { clip, box } = sceneCrop(scene, DEFAULT_SETUP_CONSTANTS, false)!;
      const [xs, ys] = [scene.floor!.map(([x]) => x), scene.floor!.map(([, y]) => y)];
      expect(clip.x).toBeCloseTo(Math.max(scene.picture.x, Math.min(...xs)));
      expect(clip.x + clip.width).toBeCloseTo(Math.min(scene.picture.x + scene.picture.width, Math.max(...xs)));
      expect(clip.y).toBeCloseTo(scene.picture.y);
      expect(clip.y + clip.height).toBeCloseTo(Math.max(...ys));
      const expected = sceneBox(screenWidth / screenHeight, clip.width / clip.height);
      expect(box.x / screenWidth).toBeCloseTo(expected.left);
      expect((box.x + box.width) / screenWidth).toBeCloseTo(expected.right);
      expect(box.y / screenHeight).toBeCloseTo(expected.top);
      expect((box.y + box.height) / screenHeight).toBeCloseTo(expected.bottom);
    });

    it("mirrors the picture when the game's camera choice is mirrored", () => {
      expect(sceneCrop(scene, DEFAULT_SETUP_CONSTANTS, false)!.transform).toMatch(/scale\([\d.]+\)/);
      expect(sceneCrop(scene, DEFAULT_SETUP_CONSTANTS, true)!.transform).toMatch(/scale\(-[\d.]+ [\d.]+\)/);

      saveCameraChoice({ mirror: true });
      draw(DEFAULT_SETUP_INPUTS, DEFAULT_SETUP_CONSTANTS, "2.5D");
      expect(document.querySelector(".setup-screen-view g[transform]")?.getAttribute("transform")).toMatch(/scale\(-/);
      expect(screen.getByText(/cropped to the floor, and mirrored/)).toBeInTheDocument();
    });
  });

  it("draws nothing when no floor fits", () => {
    draw({ ...DEFAULT_SETUP_INPUTS, roomLength: 1 });
    expect(document.querySelector(".setup-screen-view")).toBeNull();
  });
});
