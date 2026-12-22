import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";
import type { GameAction } from "../../src/entities/data/scenes/GameSceneData";
import { patchGame } from "./fixtures/patchRepository";

/**
 * The rules demo's Caricature stage, played by mouse-feet (no camera) with motion reduced, with rules added if asked. It counts the
 * sounds the page plays, in `window.plays`. `shortSound` serves the demo's chime as the alien's sound, so it ends
 * quickly.
 */
const openCaricature = async (page: Page, { shortSound = false, actions = [] as GameAction[] } = {}) => {
  // Scene changes are then immediate, as input waits while one runs; the head still moves as the alien talks
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    Object.assign(window, { plays: 0 });
    HTMLMediaElement.prototype.play = function () {
      Object.assign(window, { plays: (window as unknown as { plays: number }).plays + 1 });
      return play.call(this);
    };
  });
  if (shortSound)
    await page.route("**/caricature/alien-talking.mp3", (route) =>
      route.fulfill({ path: "public/games/rules-demo/chime.wav", contentType: "audio/wav" }),
    );
  await patchGame(page, "rules-demo", (game) => {
    const stage = game.stages.find(({ id }) => id === "caricature")!;
    if (actions.length > 0) stage.challenges[0].scenes[0].component.rules!.push({ on: { after: 500 }, do: actions });
  });
  await page.goto("/game/rules-demo/play?noCamera=true");
  await page.locator("#demo-title").click();
  await page.locator("#stage-link-caricature").click();
  await expect(page.locator("#alien")).toBeVisible({ timeout: 15_000 });
};

/** A part's box on screen. */
const boxOf = async (page: Page, role: string, index = 0) =>
  (await page.locator(`#alien > [data-role="${role}"]`).nth(index).boundingBox())!;

/** How many sounds the page has started. */
const plays = (page: Page) => page.evaluate(() => (window as unknown as { plays: number }).plays);

/** Stands on the alien's mat, near its front left corner, clear of the alien. */
const stepOn = async (page: Page) => {
  const mat = (await page.locator("#alien-mat").boundingBox())!;
  await page.mouse.move(mat.x + mat.width * 0.15, mat.y + mat.height * 0.9, { steps: 3 });
};

/** Steps off the mat, onto the floor at the front. */
const stepOff = async (page: Page) => {
  const viewport = page.viewportSize()!;
  await page.mouse.move(viewport.width * 0.1, viewport.height * 0.95);
};

test("assembles the alien from its parts: head on the torso, arms at its sides, legs below", async ({ page }) => {
  await openCaricature(page);
  await expect.poll(() => page.locator("#alien").evaluate((alien) => alien.style.aspectRatio)).not.toBe("");
  const [torso, headBottom, headTop, left, right, legs] = await Promise.all([
    boxOf(page, "torso"),
    boxOf(page, "head-bottom"),
    boxOf(page, "head-top"),
    boxOf(page, "arm", 0),
    boxOf(page, "arm", 1),
    boxOf(page, "leg"),
  ]);
  expect(headTop.y + headTop.height).toBeLessThanOrEqual(headBottom.y + 1);
  expect(headBottom.y + headBottom.height).toBeLessThan(torso.y);
  expect(left.x + left.width).toBeLessThan(torso.x);
  expect(right.x).toBeGreaterThan(torso.x + torso.width);
  expect(legs.y).toBeGreaterThan(torso.y + torso.height);
  await page.screenshot({ path: test.info().outputPath("alien.png") });
});

test("talks while a player stands on its mat, until its sound ends, and again when they step back on", async ({
  page,
}) => {
  await openCaricature(page, { shortSound: true });
  const resting = await boxOf(page, "head-top");
  await stepOn(page);
  await expect(page.locator("#alien")).toHaveAttribute("data-speaking", "");
  await expect.poll(async () => (await boxOf(page, "head-top")).y).not.toBe(resting.y);
  await expect(page.locator("#alien")).not.toHaveAttribute("data-speaking", { timeout: 10_000 });
  expect((await boxOf(page, "head-top")).y).toBeCloseTo(resting.y, 0);
  expect(await plays(page)).toBe(1);

  await stepOff(page);
  await stepOn(page);
  await expect(page.locator("#alien")).toHaveAttribute("data-speaking", "");
  expect(await plays(page)).toBe(2);
});

test("doesn't start again when a player steps back onto the mat while it talks", async ({ page }) => {
  await openCaricature(page);
  await stepOn(page);
  await expect(page.locator("#alien")).toHaveAttribute("data-speaking", "");
  await stepOff(page);
  await stepOn(page);
  await page.waitForTimeout(500);
  await expect(page.locator("#alien")).toHaveAttribute("data-speaking", "");
  expect(await plays(page)).toBe(1);
});

test("slides across the floor as one item, as any floor item does", async ({ page }) => {
  await openCaricature(page, { actions: [{ effect: "item-slide", target: "#alien", to: { x: 20 }, durationMs: 300 }] });
  await expect(page.locator("#alien")).toHaveAttribute("data-floor-x", "20");
  // It started over the middle of its mat, which stays where it is; it ends well to its left, its parts with it
  const mat = (await page.locator("#alien-mat").boundingBox())!;
  const centreOf = async () => {
    const torso = await boxOf(page, "torso");
    return torso.x + torso.width / 2;
  };
  await expect.poll(centreOf).toBeLessThan(mat.x + mat.width / 2 - 100);
});

test("rests while its speech is paused, and talks on as it resumes", async ({ page }) => {
  await openCaricature(page, {
    actions: [
      { speak: "#alien", audio: "alien-talking" },
      { pauseSpeaking: "#alien", delayMs: 300 },
      { resumeSpeaking: "#alien", delayMs: 1500 },
    ],
  });
  const alien = page.locator("#alien");
  await expect(alien).toHaveAttribute("data-speaking", "paused");
  const resting = await alien.locator('[data-role="head-top"]').evaluate((head) => getComputedStyle(head).translate);
  expect(resting).toBe("none");
  await expect(alien).toHaveAttribute("data-speaking", "");
  expect(await plays(page)).toBe(2); // its sound, played again from where it paused
});
