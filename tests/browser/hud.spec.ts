import { expect, test } from "@playwright/test";

/** A game played without the camera, so the HUD can be tried without the vision model. */
const PLAY = "/game/magic-trifle/play?noCamera=true";

test("pops the menu out to a window that drives the game, and brings the buttons back when it closes", async ({
  page,
}) => {
  await page.goto(PLAY);
  await expect(page.getByRole("button", { name: "Menu" })).toBeVisible();

  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Pop out" }).click();
  const popout = await opened;
  await expect(popout.getByRole("combobox", { name: "Pick a scene" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Menu" })).toBeHidden();

  await popout.getByRole("textbox", { name: "Keyword" }).fill("SNOW");
  await expect(page.locator("output.hud-typing")).toHaveText("SNOW");

  await popout.close();
  await expect(page.getByRole("button", { name: "Menu" })).toBeVisible();
});
