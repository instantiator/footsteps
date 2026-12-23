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

test("goes from the title straight into the landing stage, not the map", async ({ page }) => {
  await openGame(page);
  await page.locator("#title-start").click();
  await expect(caption(page)).toHaveText("Intergalactic distress call");
});

test("lets the operator start the game from the title", async ({ page }) => {
  await openGame(page);
  await fire(page, "Start the game");
  await expect(caption(page)).toHaveText("Intergalactic distress call");
});

test("plays through every stage, returning to the map between the island's stages", async ({ page }) => {
  test.slow();
  await openGame(page);
  await page.locator("#title-start").click();
  for (const scene of ["Intergalactic distress call", "Spaceship launch", "Wizard encounter"]) {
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
