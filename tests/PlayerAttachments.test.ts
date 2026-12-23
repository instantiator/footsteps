import { describe, expect, it } from "vitest";
import { attachToFeet, attachToPlayers, floorAreasAt, torsoOf } from "../src/components/core/scene/PlayerAttachments";

/** A mask `width` by `height` with a rectangle of body from (left, top) to (right, bottom), inclusive. */
const maskWith = (width: number, height: number, [left, top, right, bottom]: number[]): Uint8Array => {
  const mask = new Uint8Array(width * height);
  for (let y = top; y <= bottom; y++) for (let x = left; x <= right; x++) mask[y * width + x] = 1;
  return mask;
};

/** A viewport holding the templates, floor areas and players given as HTML. */
const viewportOf = (html: string): HTMLElement => {
  const viewport = document.createElement("div");
  viewport.innerHTML = html;
  document.body.replaceChildren(viewport);
  return viewport;
};

const TEMPLATE = '<template data-player-attachment="torso"><img class="jetpack" alt=""></template>';
const LEDGE = '<div id="beyond-ledge" data-floor-area="0 0 100 30"></div>';
const PLAYER = '<div class="playerWrapper player-1"><canvas style="transform: scaleX(-1)"></canvas></div>';

describe("torsoOf", () => {
  it("is centred across the body, a little over a third of the way down it", () => {
    expect(torsoOf(maskWith(10, 20, [2, 0, 5, 19]), 10, 20)).toEqual({ x: 0.35, y: 0.35, height: 1 });
  });

  it("is undefined for an empty mask", () => {
    expect(torsoOf(new Uint8Array(100), 10, 10)).toBeUndefined();
  });
});

describe("floorAreasAt", () => {
  it("names the floor areas with ids under a position, and nothing off them or unseen", () => {
    const viewport = viewportOf(`${LEDGE}<div id="seat" data-floor-area="20 20 40 40"></div>`);
    expect(floorAreasAt({ x: 25, y: 25 }, viewport)).toBe("beyond-ledge seat");
    expect(floorAreasAt({ x: 50, y: 80 }, viewport)).toBe("");
    expect(floorAreasAt(null, viewport)).toBe("");
  });
});

describe("attachToPlayers", () => {
  const player = {
    number: 1,
    mask: maskWith(10, 20, [2, 0, 5, 19]),
    width: 10,
    height: 20,
    position: { x: 50, y: 10 },
  };

  it("puts a copy of the template at each player's torso, mirrored with them, saying which areas they're on", () => {
    const viewport = viewportOf(TEMPLATE + LEDGE + PLAYER);
    attachToPlayers(viewport, [player]);
    const layer = viewport.querySelector<HTMLElement>(".player-1 > .player-attachments")!;
    const jetpack = layer.querySelector<HTMLElement>("img.jetpack")!;
    expect(layer.style.transform).toBe("scaleX(-1)");
    expect([jetpack.style.left, jetpack.style.top, jetpack.style.getPropertyValue("--player-height")]).toEqual([
      "35%",
      "35%",
      "100.00%",
    ]);
    expect(jetpack.dataset.on).toBe("beyond-ledge");
    expect(jetpack.getAttribute("data-player-attachment")).toBe("torso");
  });

  it("keeps one copy from frame to frame, and removes it once the templates go", () => {
    const viewport = viewportOf(TEMPLATE + PLAYER);
    attachToPlayers(viewport, [player]);
    const first = viewport.querySelector("img.jetpack");
    attachToPlayers(viewport, [{ ...player, position: { x: 50, y: 80 } }]);
    expect(viewport.querySelectorAll("img.jetpack")).toHaveLength(1);
    expect(viewport.querySelector("img.jetpack")).toBe(first);
    viewport.querySelector("template")!.remove();
    attachToPlayers(viewport, [player]);
    expect(viewport.querySelector(".player-attachments")).toBeNull();
  });

  it("waits for a player's wrapper", () => {
    const viewport = viewportOf(TEMPLATE);
    expect(() => attachToPlayers(viewport, [player])).not.toThrow();
    expect(viewport.querySelector(".player-attachments")).toBeNull();
  });
});

describe("attachToFeet", () => {
  it("stands the attachment above the pointer's feet, at a body four footprints tall", () => {
    const viewport = viewportOf(`${TEMPLATE}${LEDGE}<div class="mouse-feet-avatar" style="--feet-width: 20px"></div>`);
    attachToFeet(viewport, { x: 50, y: 10 });
    const jetpack = viewport.querySelector<HTMLElement>(".mouse-feet-avatar img.jetpack")!;
    expect([jetpack.style.top, jetpack.style.getPropertyValue("--player-height")]).toEqual(["-52px", "80.0px"]);
    expect(jetpack.dataset.on).toBe("beyond-ledge");
  });
});
