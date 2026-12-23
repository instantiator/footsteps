import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";
import { completeChallenge, fire, goToScene, submitKeyword } from "./fixtures/hudDriver";

/** Unicornica blackout, played without the camera, with motion reduced so scene changes are immediate. */
const openGame = async (page: Page) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/game/unicornica/play?noCamera=true");
};

/** The caption a scene's placeholder shows. */
const caption = (page: Page) => page.locator(".unicornica-placeholder");

/** The phone of the distress call, the first scene. */
const callScreen = (page: Page) => page.locator(".call-screen");

test("goes from the title straight into the landing stage, not the map", async ({ page }) => {
  await openGame(page);
  await page.locator("#title-start").click();
  await expect(callScreen(page)).toBeVisible();
});

test("lets the operator start the game from the title", async ({ page }) => {
  await openGame(page);
  await fire(page, "Start the game");
  await expect(callScreen(page)).toBeVisible();
});

test("plays through every stage, returning to the map between the island's stages", async ({ page }) => {
  test.slow();
  await openGame(page);
  await page.locator("#title-start").click();
  await expect(callScreen(page)).toBeVisible();
  await completeChallenge(page);
  for (const scene of ["Spaceship launch", "Wizard encounter"]) {
    await expect(caption(page)).toHaveText(scene);
    await completeChallenge(page);
  }
  await expect(caption(page)).toHaveText("Reindeer-icorn puzzle");
  const island = [
    { stage: /Stage 2: Forest/, scene: "Puppy-corn puzzle", keyword: "BEACH" },
    { stage: /Stage 3: Beach/, scene: "Dungbeetle-corn puzzle", keyword: "CAVES" },
    { stage: /Stage 4: Caves/, scene: "Spidey-corn puzzle", keyword: "MOUNTAIN" },
    { stage: /Stage 5: Mountain/, scene: "Dino-corn puzzle", keyword: "WATERFALL" },
  ];
  let keyword = "FOREST";
  for (const { stage, scene, keyword: next } of island) {
    await submitKeyword(page, keyword);
    await expect(caption(page)).toHaveText("The island map");
    await goToScene(page, stage);
    await expect(caption(page)).toHaveText(scene);
    keyword = next;
  }
  await submitKeyword(page, keyword);
  await goToScene(page, /Stage 6: Waterfall/);
  await expect(caption(page)).toHaveText("Kitty-corn rescue");
  await completeChallenge(page);
  await expect(caption(page)).toHaveText("Magic spell at the start");
  await completeChallenge(page);
  await expect(caption(page)).toHaveText("Planet Unicornica is saved!");
});

test("draws the rocky ledge under a starry sky, at 16:9 and 4:3", async ({ page }) => {
  await openGame(page);
  await goToScene(page, /Challenge 1\.3: Wizard/);
  await expect(page.locator(".ledge-sky .star")).toHaveCount(60);
  await expect(page.locator(".ledge-rocks").first()).toBeVisible();
  for (const [name, size] of [
    ["ledge-16x9", { width: 1280, height: 720 }],
    ["ledge-4x3", { width: 1024, height: 768 }],
  ] as const) {
    await page.setViewportSize(size);
    await page.waitForTimeout(500);
    await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  }
});

test("rings, answers and ends the distress call from the operator's triggers", async ({ page }) => {
  await page.addInitScript(() => {
    const played: string[] = [];
    Object.assign(window, { played });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      played.push(this.src);
      return play.call(this);
    };
  });
  await openGame(page);
  await page.locator("#title-start").click();
  const phone = page.locator(".phone");
  await expect(phone).toBeHidden();
  await fire(page, "Start call");
  await expect(callScreen(page)).toHaveClass(/call-ringing/);
  await expect(phone).toBeVisible();
  await fire(page, "Call sound");
  await fire(page, "Answer");
  await expect(callScreen(page)).toHaveClass(/call-answered/);
  await expect(callScreen(page)).not.toHaveClass(/call-ringing/);
  await fire(page, "Call sound");
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { played: string[] }).played.join(" ")))
    .toMatch(/ringer[^ ]*\.mp3.* .*mumbling-\d\.mp3/);
  await fire(page, "End call");
  await expect(phone).toBeHidden();
});
