import type { Page } from "@playwright/test";
import { expect, test, pauseClock } from "./fixtures/test";
import { standOnStart } from "./fixtures/resetStart";

/** Opens the rules-demo weather stage, without the camera and with reduced motion, under a controllable clock. */
const openWeather = async (page: Page): Promise<void> => {
  await page.clock.install();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/game/rules-demo/play?noCamera=true");
  await page.locator("#demo-title").click();
  await page.locator("#stage-link-weather").click();
  await standOnStart(page);
  // Runs out the 3-2-1 before the stage
  await expect(page.locator("#reset-count")).toBeVisible();
  await page.clock.runFor(4000);
  await expect(page.locator("#weather-label")).toBeVisible();
  // From here only the test moves time
  await pauseClock(page);
};

/**
 * Jumps the clock on by `ms`, firing the timers that fall due once rather than drawing every frame between (which
 * took minutes without a GPU), then runs a little more for weather to ease in.
 */
const advance = async (page: Page, ms: number): Promise<void> => {
  await page.clock.fastForward(ms);
  await page.clock.runFor(2500);
};

test("the weather stage cycles through its phases, each starting its weather", async ({ page }) => {
  await openWeather(page);
  const label = page.locator("#weather-label");
  await expect(label).toHaveText("Clear");

  await advance(page, 30000);
  await expect(label).toHaveText("Dark");
  await expect
    .poll(() => page.locator(".weatherDark").evaluate((el) => Number(getComputedStyle(el).opacity)))
    .toBeGreaterThan(0);

  // Clearing the dark and starting rain in one run leaves the rain on
  await advance(page, 30000);
  await expect(label).toHaveText("Rain");
  await expect(page.locator("canvas.weatherLayer").first()).toBeAttached();
  await expect(page.locator(".weatherDark")).toHaveCount(0);

  // Snow, blizzard, fog, smoke, then storm
  for (let phase = 0; phase < 5; phase++) await advance(page, 30000);
  await expect(label).toHaveText("Storm");
});
