import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";
import { clickTitle } from "./fixtures/titleClick";
import {
  cropPlacement,
  DEFAULT_CORNERS,
  floorCrop,
  floorToViewport,
  floorWidthRatio,
  type Corners,
  type FloorView,
} from "../../src/components/camera/FloorGeometry";
import { MODEL_TIMEOUT, seedCalibration } from "./fixtures/cameraGame";
import { installCameraDrawCounter } from "./fixtures/cameraDraws";
import { installFakeCamera } from "./fixtures/fakeCamera";
import { peoplePhotoUrls } from "./fixtures/people/people";
import type { GameSpectatorsData } from "../../src/entities/data/scenes/GameSpectatorsData";
import { standOnStart } from "./fixtures/resetStart";
import { patchGame } from "./fixtures/patchRepository";

/** The floor the demo shows with the default calibration, unmirrored, as a new camera choice is, in its scene box. */
const VIEW: FloorView = {
  corners: DEFAULT_CORNERS,
  crop: cropPlacement(floorCrop(DEFAULT_CORNERS), false),
  mirrored: false,
};

/**
 * Leaves out Walk around's start and its spring, which the fake camera's person can't step on or off: they would
 * hold the room back, or reset it again and again.
 */
/** Changes to the demo for a test: how spectators are drawn, and whether the overview shows beneath Walk around. */
interface WalkAroundPatch {
  spectators?: GameSpectatorsData;
  showOverview?: boolean;
}

const withoutStartOrSpring = async (page: Page, { spectators, showOverview }: WalkAroundPatch) => {
  await patchGame(page, "rules-demo", (game) => {
    if (spectators) game.modules = { ...game.modules, spectators };
    const stage = game.stages.find(({ id }) => id === "depth")!;
    if (showOverview) stage.showOverview = true;
    const scene = stage.challenges.find((challenge) => challenge.id === "walk-around")!.scenes[0];
    delete scene.resetScene;
    scene.component.rules = scene.component.rules!.filter(
      ({ on }) => !("target" in on) || on.target !== "#depth-spring",
    );
    scene.component.manualTriggers = scene.component.manualTriggers?.filter(({ id }) => id !== "on-spring");
  });
};

/**
 * Opens the demo's "Walk around" stage, past its scroll: with a camera, a fake one showing a person; without one, by
 * mouse-feet, standing on the start.
 */
const openWalkAround = async (
  page: Page,
  {
    camera = true,
    query = "",
    corners = DEFAULT_CORNERS,
    ...patch
  }: WalkAroundPatch & { camera?: boolean; query?: string; corners?: Corners } = {},
) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  if (camera) {
    await page.context().grantPermissions(["camera"]);
    await installFakeCamera(page, peoplePhotoUrls());
    await installCameraDrawCounter(page);
    await seedCalibration(page, corners);
    await withoutStartOrSpring(page, patch);
  }
  const params = new URLSearchParams(query);
  if (!camera) params.set("noCamera", "true");
  await page.goto(`/game/rules-demo/play?${params.toString()}`);
  await page.locator("#demo-title").click({ force: true });
  await page.locator("#stage-link-depth").click();
  await page.getByLabel("Next page").click();
  await page.locator('input[name="answer"]').fill("walk");
  if (!camera) await standOnStart(page);
  await expect(page.locator("#depth-far")).toBeVisible();
  if (camera) await page.evaluate(() => window.__fakeCamera.setImage("photo:jumping-side-on"));
};

/** The z-index an element computes to. */
const zIndexOf = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => Number(getComputedStyle(element).zIndex));

/** Where an item's bottom centre is drawn, and how much it is scaled, relative to the scene box. */
const drawnAt = (page: Page, selector: string) =>
  page.locator(selector).evaluate((element: HTMLElement) => {
    const viewport = document.querySelector(".floorScene .sceneBox")!.getBoundingClientRect();
    const drawn = element.getBoundingClientRect();
    return {
      x: drawn.left + drawn.width / 2 - viewport.left,
      y: drawn.bottom - viewport.top,
      scale: drawn.width / element.offsetWidth,
      viewport: { width: viewport.width, height: viewport.height },
    };
  });

test("stands each floor item on its floor spot, shrunk by how far back it is", async ({ page }) => {
  await openWalkAround(page, { camera: false });
  for (const [selector, floor] of [
    ["#depth-near", { x: 75, y: 80 }],
    ["#depth-far", { x: 20, y: 30 }],
  ] as const) {
    await expect
      .poll(async () => {
        const { x, y, scale, viewport } = await drawnAt(page, selector);
        const spot = floorToViewport(VIEW, floor);
        const ratio = floorWidthRatio(VIEW, viewport, floor.y);
        return [
          Math.abs(x - spot.x * viewport.width) < 2,
          Math.abs(y - spot.y * viewport.height) < 2,
          Math.abs(scale - ratio) < 0.01,
        ];
      })
      .toEqual([true, true, true]);
  }
});

test("stands a floor item inside a moved and scaled wrapper where it stands without one", async ({ page }) => {
  await openWalkAround(page, { camera: false });
  const drawn = () =>
    page.locator("#depth-far").evaluate((element) => {
      const { left, top, width, height } = element.getBoundingClientRect();
      return [left, top, width, height].map(Math.round);
    });
  // Placed, and still: two readings in a row agree (one early reading could catch it mid-move)
  let unwrapped: number[] = [];
  await expect
    .poll(async () => {
      const [before, now] = [unwrapped, await drawn()];
      unwrapped = now;
      return now.every((value, i) => value === before[i]);
    })
    .toBe(true);

  await page.locator("#depth-far").evaluate((element) => {
    const wrapper = document.createElement("div");
    wrapper.style.cssText = "position: absolute; inset: 0; translate: 40px 25px; scale: 0.7";
    element.replaceWith(wrapper);
    wrapper.append(element);
  });

  await expect
    .poll(async () => (await drawn()).map((value, i) => Math.abs(value - unwrapped[i]) <= 2))
    .toEqual([true, true, true, true]);
});

test("sorts a player among the floor items, in one stacking context", async ({ page }) => {
  await openWalkAround(page);
  const canvas = "#character-canvas-container .player";
  await expect.poll(() => zIndexOf(page, canvas), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(-1000);

  // The photo's person stands about two thirds of the way down the picture: between the far post and the near one
  const [far, near, player] = await Promise.all([
    zIndexOf(page, "#depth-far"),
    zIndexOf(page, "#depth-near"),
    zIndexOf(page, canvas),
  ]);
  expect(far).toBe(-970);
  expect(near).toBe(-920);
  expect(player).toBeGreaterThan(far);
  expect(player).toBeLessThan(near);

  // Nothing between them and the stack may form a stacking context, or the z-indexes wouldn't compare
  const breaks = await page.evaluate(() => {
    const stack = document.querySelector("#scene-interaction")!;
    const ancestors = (element: Element) => {
      const found: string[] = [];
      for (let node = element.parentElement; node && node !== stack; node = node.parentElement) {
        const style = getComputedStyle(node);
        const positioned = style.position !== "static" && style.zIndex !== "auto";
        if (positioned || style.transform !== "none" || style.opacity !== "1" || style.isolation === "isolate") {
          found.push(node.id || node.className);
        }
      }
      return found;
    };
    return [...ancestors(document.querySelector("#depth-far")!), ...ancestors(document.querySelector(".player")!)];
  });
  expect(breaks).toEqual([]);
});

test("sorts a floor item from the overview shown beneath a challenge among that challenge's player", async ({
  page,
  expectConsole,
}) => {
  // The intro scroll, shown over the overview, warns that a camera player can't type its answer
  expectConsole(/a typed answer can't be given by camera/);
  await page.route("**/games/rules-demo/stages.html", async (route) => {
    const response = await route.fetch();
    const post = '<div id="overview-post" class="demo-depth-item" data-floor-x="10" data-floor-y="90">Overview</div>';
    await route.fulfill({ response, body: (await response.text()).replace(/<\/div>\s*$/, `${post}</div>`) });
  });
  await openWalkAround(page, { showOverview: true });
  const canvas = "#character-canvas-container .player";
  await expect.poll(() => zIndexOf(page, canvas), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(-1000);

  await expect(page.locator("#scene-interaction #overview-post")).toBeAttached();
  const [far, post, player] = await Promise.all([
    zIndexOf(page, "#depth-far"),
    zIndexOf(page, "#overview-post"),
    zIndexOf(page, canvas),
  ]);
  expect(post).toBe(-910);
  expect(player).toBeGreaterThan(far);
  expect(player).toBeLessThan(post);
});

test("paints a far post behind the player's canvas and a near one in front", async ({ page }) => {
  await openWalkAround(page);
  const canvas = page.locator("#character-canvas-container .player").first();
  await expect
    .poll(() => canvas.evaluate((c) => Number(c.style.zIndex)), { timeout: MODEL_TIMEOUT })
    .toBeGreaterThan(-1000);

  const topmostAt = (selector: string) =>
    page.evaluate((target) => {
      const { left, top, width, height } = document.querySelector(target)!.getBoundingClientRect();
      // Decoration and the silhouette take no clicks, so let this check find what's drawn
      const seeAll = document.head.appendChild(document.createElement("style"));
      seeAll.textContent = ".sceneLayer *, #character-canvas-container .player { pointer-events: auto !important; }";
      const stack = document.elementsFromPoint(left + width / 2, top + height / 2);
      seeAll.remove();
      return stack
        .map((element) => element.id || element.tagName)
        .filter((id) => id === target.slice(1) || id === "CANVAS");
    }, selector);

  await expect.poll(() => topmostAt("#depth-far")).toEqual(["CANVAS", "depth-far"]);
  await expect.poll(() => topmostAt("#depth-near")).toEqual(["depth-near", "CANVAS"]);
});

test("keeps an item that isn't on the floor in front of the player, where a click still reaches it", async ({
  page,
}) => {
  await openWalkAround(page);
  const done = page.locator("#depth-done");
  await expect
    .poll(() => zIndexOf(page, "#character-canvas-container .player"), { timeout: MODEL_TIMEOUT })
    .toBeGreaterThan(-1000);

  await expect(done).toHaveCSS("z-index", "auto");
  await done.click();
  await expect(page.locator("#stage-link-depth")).toHaveClass(/completed/);
});

test("shows where player 1 stands, and puts a ring under them", async ({ page }) => {
  await openWalkAround(page);
  const position = page.locator("#depth-position");
  await expect(position).toContainText("Player 1 is at", { timeout: MODEL_TIMEOUT });
  const [, x, y] = /at (-?[\d.]+) across, (-?[\d.]+) forward/.exec((await position.textContent()) ?? "")!.map(Number);
  expect(y).toBeGreaterThan(30);
  expect(y).toBeLessThan(80);
  await expect(page.locator("#depth-ring")).toHaveAttribute("data-floor-x", String(x));
});

test("draws the height of each player's ground point as a line when debugging", async ({ page }) => {
  await openWalkAround(page, { query: "?debug=true" });
  const canvas = page.locator("#character-canvas-container .player").first();
  await expect
    .poll(() => canvas.evaluate((c) => Number(c.style.zIndex)), { timeout: MODEL_TIMEOUT })
    .toBeGreaterThan(-1000);

  const hasDepthLine = () =>
    canvas.locator("canvas").evaluate((element) => {
      const data = window.__readPixels(element as HTMLCanvasElement);
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] === 0 && data[i + 1] === 255 && data[i + 2] === 0 && data[i + 3] === 255) return true;
      }
      return false;
    });
  await expect.poll(hasDepthLine).toBe(true);
});

for (const screen of [
  { width: 1600, height: 600 },
  { width: 600, height: 900 },
]) {
  test(`fits the scene box to the floor on a ${screen.width}×${screen.height} screen, and plays in it`, async ({
    page,
  }) => {
    await page.setViewportSize(screen);
    await openWalkAround(page, { camera: false });
    const { box, viewport } = await page.evaluate(() => ({
      box: document.querySelector(".floorScene .sceneBox")!.getBoundingClientRect().toJSON() as DOMRect,
      viewport: document.querySelector("#game-viewport")!.getBoundingClientRect().toJSON() as DOMRect,
    }));
    // The box takes the default floor's crop of a 4:3 image, as large as fits, centred on the screen's bottom edge
    expect(box.width / box.height).toBeCloseTo((0.84 * 4) / 3 / 0.9, 2);
    expect(box.bottom).toBeCloseTo(viewport.bottom, 0);
    expect(box.left - viewport.left).toBeCloseTo(viewport.right - box.right, 0);
    expect(Math.max(box.width / viewport.width, box.height / viewport.height)).toBeCloseTo(1, 2);

    await expect
      .poll(async () => {
        const { x, y, viewport: size } = await drawnAt(page, "#depth-near");
        const spot = floorToViewport(VIEW, { x: 75, y: 80 });
        return Math.abs(x - spot.x * size.width) < 2 && Math.abs(y - spot.y * size.height) < 2;
      })
      .toBe(true);
    await page.locator("#depth-near-mat").hover({ force: true });
    await expect(page.locator("#depth-near")).toHaveClass(/demo-depth-lit/);
  });
}

test("pins the debug readouts to the screen's top, beside the HUD's menu bar, not the enlarged camera image's corner", async ({
  page,
}) => {
  // A floor in the middle of the picture, so its crop enlarges the image well past the screen
  const corners = {
    backLeft: { x: 0.35, y: 0.45 },
    backRight: { x: 0.65, y: 0.45 },
    frontRight: { x: 0.7, y: 0.7 },
    frontLeft: { x: 0.3, y: 0.7 },
  };
  await openWalkAround(page, { query: "?debug=true", corners });
  await expect(page.locator("output.vision-stats")).toBeAttached({ timeout: MODEL_TIMEOUT });
  const boxes = await page.evaluate(() => {
    const rect = (selector: string) => document.querySelector(selector)!.getBoundingClientRect().toJSON() as DOMRect;
    return {
      image: rect("#character-canvas-container"),
      viewport: rect("#game-viewport"),
      stats: rect("output.vision-stats"),
      people: rect("output.vision-people"),
      menuBar: rect("#hud-left"),
    };
  });
  expect(boxes.image.left).toBeLessThan(boxes.viewport.left - 10);
  for (const readout of [boxes.stats, boxes.people]) {
    expect(readout.left).toBeGreaterThan(boxes.menuBar.right);
    expect(readout.left).toBeLessThan(boxes.menuBar.right + 20);
    expect(readout.top).toBeGreaterThanOrEqual(boxes.viewport.top - 1);
    expect(readout.top).toBeLessThan(boxes.viewport.bottom);
  }
});

test("runs the frame readout along the top on one line, between the HUD's bars", async ({ page }) => {
  await openWalkAround(page, { query: "?debug=true" });
  const stats = page.locator("output.vision-stats");
  await expect(stats).toBeAttached({ timeout: MODEL_TIMEOUT });
  const [readout, left, right] = await Promise.all([
    stats.boundingBox(),
    page.locator("#hud-left").boundingBox(),
    page.locator("#hud-right").boundingBox(),
  ]);
  const lineHeight = await stats.evaluate((element) => parseFloat(getComputedStyle(element).lineHeight) || 20);
  expect(readout!.height).toBeLessThan(lineHeight * 1.8);
  expect(readout!.x).toBeGreaterThanOrEqual(left!.x + left!.width);
  expect(readout!.x + readout!.width).toBeLessThanOrEqual(right!.x + 1);
});

test("lists each person when debugging: player or spectator, where they stand, and how far off the floor", async ({
  page,
}) => {
  await openWalkAround(page, { query: "?debug=true" });
  const person = page.locator("output.vision-people [data-person-id]").first();
  await expect(person).toBeAttached({ timeout: MODEL_TIMEOUT });
  await expect(person).toHaveAttribute("data-role", /^(player|spectator|held)$/);
  await expect(person).toHaveText(/^(P\d+|#\d+) (player|spectator|held)( \(-?\d+, -?\d+\))? off [\d.]+/);
});

/** The first player's own canvas, which the spike moves and shrinks. */
const playerCanvas = (page: Page) => page.locator("#character-canvas-container .player canvas").first();

test("draws players smaller and moves them further with the playerScale and motionGain spike", async ({ page }) => {
  await openWalkAround(page, { query: "playerScale=0.5&motionGain=2" });
  await expect(playerCanvas(page)).toHaveCSS("transform", /^matrix\(0\.[1-6]/, { timeout: MODEL_TIMEOUT });
});

test("draws players life-size where they stand without the spike", async ({ page }) => {
  await openWalkAround(page);
  await expect(playerCanvas(page)).toBeAttached({ timeout: MODEL_TIMEOUT });
  await expect(playerCanvas(page)).toHaveCSS("transform", "none");
});

test("outlines the floor, shades what's off it, and marks the player's feet when debugging", async ({ page }) => {
  await openWalkAround(page, { query: "?debug=true" });
  const overlay = page.locator("#debug-overlay-container");
  await expect(overlay.locator("polygon")).toBeAttached();
  await expect(overlay.locator("path.floorOffFloor")).toBeAttached();
  await expect(overlay.locator(".floorMarkerOn, .floorMarkerOff").first()).toBeAttached({ timeout: MODEL_TIMEOUT });

  // The overlay covers the whole camera image, which a 2.5D scene crops: wider than the scene box
  const widths = await page.evaluate(() =>
    [".floorScene .sceneBox", "#debug-overlay-container", "#character-canvas-container"].map(
      (selector) => document.querySelector(selector)!.getBoundingClientRect().width,
    ),
  );
  expect(widths[1]).toBeGreaterThan(widths[0]);
  expect(widths[1]).toBeCloseTo(widths[2], 0);
});

/** Where a surface is drawn, as a box around it, relative to the scene box. */
const surfaceBox = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => {
      const viewport = document.querySelector(".floorScene .sceneBox")!.getBoundingClientRect();
      const drawn = element.getBoundingClientRect();
      return {
        left: drawn.left - viewport.left,
        top: drawn.top - viewport.top,
        right: drawn.right - viewport.left,
        bottom: drawn.bottom - viewport.top,
        width: viewport.width,
        height: viewport.height,
      };
    });

test("tiles Walk around's floor, and springs the player off its spring, back to the start", async ({ page }) => {
  await openWalkAround(page, { camera: false });
  const tilesBox = () =>
    page.locator(".demo-tile[data-floor-area]").evaluateAll((elements) => {
      const viewport = document.querySelector(".floorScene .sceneBox")!.getBoundingClientRect();
      const boxes = elements.map((element) => element.getBoundingClientRect());
      return {
        count: boxes.length,
        left: Math.min(...boxes.map(({ left }) => left)) - viewport.left,
        top: Math.min(...boxes.map(({ top }) => top)) - viewport.top,
        right: Math.max(...boxes.map(({ right }) => right)) - viewport.left,
        bottom: Math.max(...boxes.map(({ bottom }) => bottom)) - viewport.top,
        width: viewport.width,
        height: viewport.height,
      };
    });
  // Every tile is placed within a frame or two of appearing
  const back = floorToViewport(VIEW, { x: 0, y: 0 }).y;
  await expect
    .poll(async () => Math.abs((await tilesBox()).top / (await tilesBox()).height - back))
    .toBeLessThan(0.005);
  const tiles = await tilesBox();
  // Together the tiles cover the floor: its front corners are the scene box's bottom corners
  expect(tiles.count).toBe(16);
  expect(tiles.left).toBeCloseTo(0, 0);
  expect(tiles.right).toBeCloseTo(tiles.width, 0);
  expect(tiles.bottom).toBeCloseTo(tiles.height, 0);

  await page.locator("#depth-spring").hover({ force: true });
  await expect(page.locator("#reset-start")).toBeVisible();
  await expect(page.locator("#depth-far")).toHaveCount(0);
});

test("lays Nanny's Magic Trifle's river on the floor, in the overview and in a stage's shared scene", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await installFakeCamera(page); // the game plays by camera; CI's runner has none
  await page.goto("/game/magic-trifle/play");
  await clickTitle(page);
  await expect(page.locator("#stages-link-stage-1")).toBeVisible();

  // The far bank stands on the floor's back edge, across the whole screen, with the forest just behind it, higher up
  const bank = await surfaceBox(page, "#overview-interaction-grid .rear-wall");
  const forest = await surfaceBox(page, "#overview-background-grid .rear-background");
  expect(bank.bottom / bank.height).toBeCloseTo(floorToViewport(VIEW, { x: 0, y: 0 }).y, 2);
  expect(bank.left).toBeLessThan(0);
  expect(bank.right).toBeGreaterThan(bank.width);
  expect(forest.bottom).toBeLessThan(bank.bottom);

  // The river runs from the bottom of the screen back to the horizon, just behind the bank
  const river = await surfaceBox(page, "#overview-background-grid .floor-background");
  expect(river.bottom).toBeGreaterThan(river.height);
  expect(river.left).toBeLessThan(0);
  expect(river.top).toBeLessThan(bank.bottom);
  expect(river.top).toBeGreaterThan(forest.bottom - 20);
  await expect(page.locator("#overview-background-grid .horizon-background")).toBeVisible();

  // The open stone floats, so it never holds still for a normal click
  await page.locator("#stages-link-stage-1").click({ force: true });
  const shared = page.locator("#stage-background-grid .floor-background");
  await expect(shared).toBeVisible();
  const stageRiver = await surfaceBox(page, "#stage-background-grid .floor-background");
  expect(stageRiver.top).toBeCloseTo(river.top, 0);
});

/** Whether something a scene draws covers each of the screen's corners and the middles of its edges, inside its rounding. */
const screenCovered = (page: Page) =>
  page.locator("#game-viewport").evaluate((viewport) => {
    const { left, top, right, bottom } = viewport.getBoundingClientRect();
    const [xs, ys] = [
      [left + 16, (left + right) / 2, right - 16],
      [top + 16, (top + bottom) / 2, bottom - 16],
    ];
    const drawn = ".screen-background, .horizon-background, .floor-background, .rear-background, .rear-wall";
    // Surfaces take no clicks, so let this check find what's drawn
    const seeAll = document.head.appendChild(document.createElement("style"));
    seeAll.textContent = ".sceneLayer * { pointer-events: auto !important; }";
    const covered = xs.flatMap((x) =>
      ys.map((y) => document.elementsFromPoint(x, y).some((element) => element.matches(drawn))),
    );
    seeAll.remove();
    return covered;
  });

for (const screen of [
  { width: 2100, height: 900 },
  { width: 900, height: 1200 },
]) {
  test(`leaves no blank space around either game's scenes on a ${screen.width}×${screen.height} screen`, async ({
    page,
  }) => {
    await page.setViewportSize(screen);
    await page.emulateMedia({ reducedMotion: "reduce" });
    const allCovered = Array<boolean>(9).fill(true);
    await installFakeCamera(page); // the game plays by camera; CI's runner has none
    await page.goto("/game/magic-trifle/play");
    await expect.poll(() => screenCovered(page)).toEqual(allCovered);
    await clickTitle(page);
    await expect(page.locator("#stages-link-stage-1")).toBeVisible();
    await expect.poll(() => screenCovered(page)).toEqual(allCovered);

    await openWalkAround(page, { camera: false });
    await expect.poll(() => screenCovered(page)).toEqual(allCovered);
  });
}

/** A floor across the top of the picture, so the photo's person, two thirds of the way down, stands off it. */
const FLOOR_BEHIND_THE_PERSON = {
  backLeft: { x: 0.25, y: 0.1 },
  backRight: { x: 0.75, y: 0.1 },
  frontRight: { x: 0.9, y: 0.3 },
  frontLeft: { x: 0.1, y: 0.3 },
};

test("hides a person standing off the floor, as a spectator", async ({ page }) => {
  await openWalkAround(page, { corners: FLOOR_BEHIND_THE_PERSON, spectators: { show: "hidden" } });
  const player = page.locator("#character-canvas-container .player").first();
  await expect(player).toBeAttached({ timeout: MODEL_TIMEOUT });
  await expect(player).toBeHidden();
});

test("draws a spectator with their look, when the game shows them", async ({ page }) => {
  const spectators: GameSpectatorsData = { show: "shown", look: { opacity: 0.4, filter: "grayscale(1)" } };
  await openWalkAround(page, { corners: FLOOR_BEHIND_THE_PERSON, spectators });
  const player = page.locator("#character-canvas-container .player[data-spectator]").first();
  await expect(player).toBeVisible({ timeout: MODEL_TIMEOUT });
  await expect(player).toHaveCSS("opacity", "0.4");
  await expect(player).toHaveCSS("filter", "grayscale(1)");
});

/** Moves the mouse to a floor point of the demo's default floor, with the button down or up as given. */
const mouseToFloor = async (page: Page, floor: { x: number; y: number }, steps = 1) => {
  const box = (await page.locator(".floorScene .sceneBox").first().boundingBox())!;
  const at = floorToViewport(VIEW, floor);
  const point = { x: box.x + at.x * box.width, y: box.y + at.y * box.height };
  await page.mouse.move(point.x, point.y, { steps });
  return point;
};

/** Where the mouse-feet avatar is drawn: its point, its footprint's size, its body's bottom and its z-index. */
const avatarDrawn = (page: Page) =>
  page.locator(".mouse-feet-avatar").evaluate((avatar: HTMLElement) => {
    const { left, top } = avatar.getBoundingClientRect();
    const body = avatar.querySelector(".mouse-feet-body")!.getBoundingClientRect();
    return {
      x: left,
      y: top,
      width: body.width,
      height: body.height,
      bottom: body.bottom,
      z: Number(avatar.style.zIndex),
    };
  });

test("draws the mouse's feet at the pointer, flat on the floor, smaller and sorted behind at the back", async ({
  page,
}) => {
  await openWalkAround(page, { camera: false });
  const front = await mouseToFloor(page, { x: 85, y: 95 });
  await expect(page.locator(".mouse-feet-avatar .mouse-feet-body")).toBeVisible();
  const atFront = await avatarDrawn(page);
  expect(atFront.x).toBeCloseTo(front.x, 0);
  expect(atFront.y).toBeCloseTo(front.y, 0);
  expect(atFront.height).toBeLessThan(atFront.width);

  await mouseToFloor(page, { x: 20, y: 20 });
  const behindPost = await avatarDrawn(page);
  expect(behindPost.width).toBeLessThan(atFront.width);
  expect(behindPost.z).toBeLessThan(await zIndexOf(page, "#depth-far"));
  expect(atFront.z).toBeGreaterThan(await zIndexOf(page, "#depth-far"));
});

test("lifts the mouse's feet over a shadow through a drag, and lands them where it ends", async ({ page }) => {
  await openWalkAround(page, { camera: false });
  const avatar = page.locator(".mouse-feet-avatar");
  await mouseToFloor(page, { x: 85, y: 95 });
  await page.mouse.down();
  const mid = await mouseToFloor(page, { x: 85, y: 40 }, 10);
  await expect(avatar).toHaveAttribute("data-airborne");
  await expect(avatar.locator(".mouse-feet-shadow")).toBeVisible();
  const lifted = await avatarDrawn(page);
  expect(lifted.y).toBeCloseTo(mid.y, 0);
  expect(lifted.bottom).toBeLessThan(mid.y);

  await page.mouse.up();
  await expect(avatar).not.toHaveAttribute("data-airborne");
  await expect(avatar.locator(".mouse-feet-shadow")).toBeHidden();
  expect((await avatarDrawn(page)).y).toBeCloseTo(mid.y, 0);
});

test("a floor area catches the pointer only where it is drawn, not as its plain box before it is placed", async ({
  page,
}) => {
  await patchGame(page, "rules-demo", (game) => {
    game.resetScenes!.start.component.rules = [
      { on: { interact: ["mouse-enter"], target: "#reset-start" }, do: [{ set: { ready: "true" } }] },
    ];
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/game/rules-demo/play?noCamera=true");
  // Clicking the title leaves the pointer resting in the middle of the screen, where Start's plain box would be
  await page.locator("#demo-title").click();
  await page.locator("#stage-link-pits").dispatchEvent("click");
  const message = page.locator("#reset-message");
  await expect(message).toHaveText("Stand on Start, or put your mouse on it");
  await page.waitForTimeout(500);
  await expect(message).toHaveText("Stand on Start, or put your mouse on it");
  await standOnStart(page);
  await expect(message).toHaveText("Get ready!");
});

test("the mouse's feet light the near post from its mat, through the ring that follows them", async ({ page }) => {
  await openWalkAround(page, { camera: false });
  const near = page.locator("#depth-near");
  await mouseToFloor(page, { x: 65, y: 65 }, 5);
  await expect(near).toHaveClass(/demo-depth-lit/);
  // The ring catches up with the feet a moment later; covering the mat, it would put the post out again
  await page.waitForTimeout(500);
  await expect(near).toHaveClass(/demo-depth-lit/);
  await mouseToFloor(page, { x: 20, y: 30 }, 5);
  await expect(near).not.toHaveClass(/demo-depth-lit/);
});

test("the mouse's feet stay on the mat behind the post, even where the post hides them", async ({ page }) => {
  await openWalkAround(page, { camera: false });
  const near = page.locator("#depth-near");
  await mouseToFloor(page, { x: 87, y: 67.5 }, 5); // the post is drawn over the footprint's left edge
  await expect(near).toHaveClass(/demo-depth-lit/);
  await mouseToFloor(page, { x: 82, y: 67.5 }, 5); // all behind the post
  await page.waitForTimeout(500);
  await expect(near).toHaveClass(/demo-depth-lit/);
});
