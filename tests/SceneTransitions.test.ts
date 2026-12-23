import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_TRANSITION,
  PLAYERS_OVER_ATTRIBUTE,
  playTransition,
  sceneryOf,
  snapshotScene,
  type ResolvedTransition,
} from "../src/components/core/layout/SceneTransitions";
import { resolveTransition } from "../src/components/core/logic/AvatarModeUtils";
import type { GameTransitionData, GameTransitionType } from "../src/entities/data/scenes/GameTransitionData";
import { challenge, game, stage } from "./data/GameBuilders";

/** A viewport holding a scene with a background, and a player layer and a scene's grid in its interaction layer, and a video. */
const viewportWithScene = (): HTMLElement => {
  const viewport = document.createElement("div");
  viewport.innerHTML = `
    <div class="gameScene">
      <div class="outerStyle scene-background" id="background-container" data-scene-scope="overview:x">
        <video id="film"></video>
      </div>
      <div class="outerStyle scene-interaction">
        <div class="outerStyle characterCanvasStack"><canvas></canvas></div>
        <div class="sceneGrid" id="interaction-grid"><div id="door"></div></div>
      </div>
    </div>`;
  document.body.append(viewport);
  return viewport;
};

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("snapshotScene", () => {
  it("copies the scene inert, without ids or scene scopes, with videos as pictures", () => {
    const scene = viewportWithScene().querySelector<HTMLElement>(".gameScene")!;
    const copy = snapshotScene(scene, true);
    expect(copy.inert).toBe(true);
    expect(copy.querySelectorAll("[id], [data-scene-scope]")).toHaveLength(0);
    expect(copy.querySelector("video")).toBeNull();
    expect(copy.querySelectorAll("canvas")).toHaveLength(2);
    expect(copy.querySelector(".characterCanvasStack")).not.toBeNull();
  });

  it("leaves the players out when they aren't included", () => {
    const scene = viewportWithScene().querySelector<HTMLElement>(".gameScene")!;
    expect(snapshotScene(scene, false).querySelector(".characterCanvasStack")).toBeNull();
  });
});

describe("playTransition", () => {
  const types: GameTransitionType[] = ["fade", "fade-direct", "slide", "static", "static-direct"];
  const quick = (type: GameTransitionType, includePlayers = true): ResolvedTransition => ({
    ...DEFAULT_TRANSITION,
    type,
    includePlayers,
    durationMs: 20,
  });

  it.each(types)("%s shows the new scene once, and leaves nothing of itself behind", async (type) => {
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:,");
    const viewport = viewportWithScene();
    const show = vi.fn();
    await playTransition(viewport, quick(type), show);
    expect(show).toHaveBeenCalledOnce();
    expect(viewport.querySelectorAll(".sceneTransitionCover")).toHaveLength(0);
  });

  it("covers the scene from the viewport with players included, and from the interaction layer, players lifted, without", async () => {
    const viewport = viewportWithScene();
    let host: Element | null | undefined;
    let lifted: boolean | undefined;
    const record = () => {
      host = viewport.querySelector(".sceneTransitionCover")?.parentElement;
      lifted = viewport.hasAttribute(PLAYERS_OVER_ATTRIBUTE);
    };
    await playTransition(viewport, quick("fade"), record);
    expect([host, lifted]).toEqual([viewport, false]);
    await playTransition(viewport, quick("fade", false), record);
    expect([host, lifted]).toEqual([viewport.querySelector(".scene-interaction"), true]);
    expect(viewport.hasAttribute(PLAYERS_OVER_ATTRIBUTE)).toBe(false);
  });

  it("moves the whole scene with the players, and only the scenery without them", () => {
    const scene = viewportWithScene().querySelector<HTMLElement>(".gameScene")!;
    expect(sceneryOf(scene, true)).toEqual([scene]);
    expect(sceneryOf(scene, false).map(({ id }) => id)).toEqual(["background-container", "interaction-grid"]);
  });

  it("only waits, then shows, without a viewport", async () => {
    vi.useFakeTimers();
    const show = vi.fn();
    const done = playTransition(null, quick("slide"), show);
    await vi.advanceTimersByTimeAsync(10);
    expect(show).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(10);
    await done;
    vi.useRealTimers();
  });
});

describe("resolveTransition", () => {
  it("takes each key from the narrowest setting: challenge scene, stage scene, stage, overview, game", () => {
    const data = game(["game-overview-title"], [stage("s", [challenge("c")], { transition: { colour: "black" } })]);
    data.modules = { transition: { type: "slide", durationMs: 500 } };
    const scene = (transition: GameTransitionData | undefined) => ({ stageId: "s", transition });
    const resolved = resolveTransition(data, {
      overviewRenderData: scene({ durationMs: 900 }),
      stageRenderData: scene({ direction: "up" }),
      challengesRenderData: [scene(undefined), scene({ type: "static" })],
    });
    expect(resolved).toEqual({ type: "static", durationMs: 900, colour: "black", direction: "up" });
  });
});
