import type { Page } from "@playwright/test";
import { expect, pauseClock, test } from "./fixtures/test";
import { played, recordPlays, stillPlaying, timesPlayed } from "./fixtures/audio";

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

/** Whether a sound played whose source matches the pattern is set to loop. */
const loops = (page: Page, pattern: RegExp) =>
  page.evaluate(
    (source) =>
      (window as unknown as { media: HTMLMediaElement[] }).media.some(
        (media) => new RegExp(source).test(media.src) && media.loop,
      ),
    pattern.source,
  );

test("the overview's music loops, and fades out before the chosen stage opens", async ({ page }) => {
  await openOverview(page);
  await expect.poll(() => stillPlaying(page, /overview-music/)).toBe(true);
  // Set to loop once it has started, so a busy machine may take a moment
  await expect.poll(() => loops(page, /overview-music/)).toBe(true);

  await page.locator("#stage-link-rings").click();
  await page.locator("#stage-link-rings").click();
  await page.waitForTimeout(500);
  await expect(page.locator("#stage-link-rings")).toBeVisible();

  await expect(page.locator(".rings-timer")).toBeVisible({ timeout: 5000 });
  // Its fade ends as the stage opens; a busy machine may draw the stage a moment first
  await expect.poll(() => stillPlaying(page, /overview-music/), { timeout: 1000 }).toBe(false);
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

/** Tada, then applause once tada has finished, at a stage's end, with its music stopped and no fanfare. */
const expectTadaThenApplause = async (page: Page, music: RegExp) => {
  // The series moves on from tada by the page's timers, so let them run
  await page.clock.resume();
  await expect
    .poll(async () => (await played(page)).match(/tada|applause/g)?.join(" "), { timeout: 10_000 })
    .toBe("tada applause");
  expect(await stillPlaying(page, /tada/)).toBe(false);
  expect(await stillPlaying(page, music)).toBe(false);
  expect(await timesPlayed(page, /fanfare/)).toBe(0);
};

test("the sliding stage plays its 60 s music through the countdown, then tada and applause in turn", async ({
  page,
}) => {
  await page.clock.install();
  await openOverview(page);
  await page.locator("#stage-link-sliding-things").click();
  await page.clock.runFor(2000);
  await expect(page.locator(".sliding-timer")).toBeVisible({ timeout: 5000 });
  await pauseClock(page);
  await expect.poll(() => stillPlaying(page, /music-60s/)).toBe(true);
  expect(await timesPlayed(page, /tada|applause/)).toBe(0);

  await page.clock.runFor(61_000);
  await expect(page.locator("#sliding-final")).toBeVisible();
  await expectTadaThenApplause(page, /music-60s/);
});

test("the rings stage loops its 15 s music through the countdown, then tada and applause in turn", async ({ page }) => {
  await page.clock.install();
  await openOverview(page);
  await page.locator("#stage-link-rings").click();
  await page.clock.runFor(2000);
  await expect(page.locator(".rings-timer")).toBeVisible({ timeout: 5000 });
  await pauseClock(page);
  await expect.poll(() => stillPlaying(page, /music-15s-loop/)).toBe(true);
  expect(await loops(page, /music-15s-loop/)).toBe(true);

  await page.clock.runFor(31_000);
  await expect(page.locator("#rings-final")).toBeVisible();
  await expectTadaThenApplause(page, /music-15s-loop/);
});
