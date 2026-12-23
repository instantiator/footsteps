import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import GameSceneComponent, { type LayerHint } from "../src/components/core/scene/GameSceneComponent";
import type { GameSceneComponentData } from "../src/entities/data/scenes/GameSceneData";
import type { GameSceneRenderData } from "../src/components/core/logic/RenderDataUtils";
import { toGameSnapshot } from "../src/entities/state/GameSnapshot";
import { decorateGameState } from "../src/components/core/logic/TemplateUtils";
import { SMALL_GAME_ID, smallRepository } from "./data/SmallGame";
import { simpleGameState } from "./data/SampleGameState";
import GameProviders from "./helpers/GameProviders";
import { DEFAULT_FLOOR_SIZE, floorScale } from "../src/components/camera/FloorSize";

const renderScene = (
  component: GameSceneComponentData,
  layerHint: LayerHint,
  resources: Record<string, string> = {},
) => {
  const scene: GameSceneRenderData = {
    purpose: "game-overview-stages",
    component,
    scope: "overview:game-overview-stages",
    run: 1,
    templateData: {
      gameState: decorateGameState(simpleGameState),
      game: toGameSnapshot("game", simpleGameState),
      componentData: {},
      data: {},
      state: {},
      resources,
      scale: floorScale(DEFAULT_FLOOR_SIZE),
      challenge: undefined,
      challengeState: undefined,
    },
    stageId: undefined,
    challengeId: undefined,
    solution: undefined,
  };
  return render(
    <GameProviders repository={smallRepository} gameId={SMALL_GAME_ID}>
      <GameSceneComponent render={scene} layerHint={layerHint} />
    </GameProviders>,
  );
};

const templateComponent: GameSceneComponentData = {
  type: "template",
  data: {},
  backgroundTemplate: { sourceType: "embedded", content: "<p>sky</p>" },
  interactionTemplate: { sourceType: "embedded", content: "<p>tree</p>" },
  overlayTemplate: { sourceType: "embedded", content: "<p>score</p>" },
};

describe("GameSceneComponent", () => {
  it("renders a dialog's pages in its overlay, on the game's image resource, and nothing in its other layers", async () => {
    const dialog: GameSceneComponentData = {
      type: "dialog",
      data: {},
      imageResource: "parchment",
      contents: [{ text: "A dialog page" }],
    };
    for (const hint of ["background", "interaction"] as const) {
      const other = renderScene(dialog, hint, { parchment: "https://img.example/p.png" });
      expect(other.container).toBeEmptyDOMElement();
      other.unmount();
    }
    const { container } = renderScene(dialog, "overlay", { parchment: "https://img.example/p.png" });
    expect(await screen.findByText("A dialog page")).toBeInTheDocument();
    await vi.waitFor(() => expect(container.querySelector("[style*='img.example/p.png']")).not.toBeNull());
  });

  it.each([
    ["background", "sky"],
    ["interaction", "tree"],
    ["overlay", "score"],
  ] as const)("renders the %s template, filling its container, and no other", async (hint, text) => {
    renderScene(templateComponent, hint);
    const element = await screen.findByText(text);
    expect(element.parentElement).toHaveClass("templateBody");
    for (const other of ["sky", "tree", "score"].filter((t) => t !== text))
      expect(screen.queryByText(other)).toBeNull();
  });

  it("renders a scroll scene as a scroll, with its text in the overlay", async () => {
    renderScene({ type: "scroll", data: {}, contents: [{ text: "Once upon a time" }, { text: "The end" }] }, "overlay");
    expect(await screen.findByText("Once upon a time")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next page" })).toBeInTheDocument();
  });

  it("draws a scroll's own templates in their layers, and its pages in front of its overlay template", async () => {
    const scroll: GameSceneComponentData = {
      type: "scroll",
      data: {},
      contents: [{ text: "A page" }],
      interactionTemplate: { sourceType: "embedded", content: "<p>a mat</p>" },
      overlayTemplate: { sourceType: "embedded", content: "<p>a score</p>" },
    };
    const interaction = renderScene(scroll, "interaction");
    expect(await screen.findByText("a mat")).toBeInTheDocument();
    expect(screen.queryByText("A page")).toBeNull();
    interaction.unmount();
    renderScene(scroll, "overlay");
    const score = await screen.findByText("a score");
    const page = await screen.findByText("A page");
    expect(score.compareDocumentPosition(page) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
