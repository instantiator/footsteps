import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";
import { recordPlays, stillPlaying, timesPlayed } from "./fixtures/audio";

/** Party games' overview, without the camera or its Start, recording the sounds it plays. */
const openOverview = async (page: Page) => {
  await recordPlays(page);
  await page.goto("/game/party-games/play?noCamera=true&skipResets=true");
  await expect(page.locator("#stage-link-rings")).toBeVisible({ timeout: 10_000 });
};

/** Closes the open stage from the HUD, back to the overview. */
const closeStage = async (page: Page) => {
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Close" }).click();
};

test("the overview's music loops, and fades out before the chosen stage opens", async ({ page }) => {
  await openOverview(page);
  await expect.poll(() => stillPlaying(page, /overview-music/)).toBe(true);
  expect(
    await page.evaluate(() =>
      (window as unknown as { media: HTMLMediaElement[] }).media.some(
        (media) => media.src.includes("overview-music") && media.loop,
      ),
    ),
  ).toBe(true);

  await page.locator("#stage-link-rings").click();
  await page.locator("#stage-link-rings").click();
  await page.waitForTimeout(500);
  await expect(page.locator("#stage-link-rings")).toBeVisible();

  await expect(page.locator(".rings-timer")).toBeVisible({ timeout: 5000 });
  expect(await stillPlaying(page, /overview-music/)).toBe(false);
});

test("going back to the overview starts its music again", async ({ page }) => {
  await openOverview(page);
  await page.locator("#stage-link-sliding-things").click();
  await expect(page.locator(".sliding-timer")).toBeVisible({ timeout: 5000 });

  await closeStage(page);
  await expect(page.locator("#stage-link-rings")).toBeVisible({ timeout: 10_000 });
  await expect.poll(() => stillPlaying(page, /overview-music/)).toBe(true);
  expect(await timesPlayed(page, /overview-music/)).toBe(2);
});
