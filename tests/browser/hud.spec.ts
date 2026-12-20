import { expect, test } from "./fixtures/test";
import { patchGame } from "./fixtures/patchRepository";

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

test("lists manual triggers in the pop-out with their symbol columns lined up, and fires one", async ({ page }) => {
  await patchGame(page, "magic-trifle", (game) => {
    const title = game.scenes.find(({ purpose }) => purpose === "game-overview-title")!;
    title.avatar = { mode: "camera", fallback: "mouse" };
    title.component.initialState = { fired: 0 };
    title.component.manualTriggers = [
      {
        id: "near",
        name: "Player near the title",
        order: 1,
        overrides: [{ interact: "body", target: "#magic-trifle-title" }],
      },
      {
        id: "far",
        name: "A much longer trigger name",
        order: 2,
        overrides: [{ interact: "hand", target: "#magic-trifle-title" }],
      },
      { id: "go", name: "Go" },
    ];
    title.component.rules = [
      ...(title.component.rules ?? []),
      { on: { interact: "body-enter", target: "#magic-trifle-title" }, do: [] },
      { on: { interact: "hand-enter", target: "#magic-trifle-title" }, do: [] },
      { on: { manual: "go" }, do: [{ set: { fired: "state.fired + 1" } }] },
    ];
  });
  await page.goto(PLAY);
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Pop out" }).click();
  const popout = await opened;

  await popout.getByRole("button", { name: /^Manual trigger:/ }).click();
  const options = popout.getByRole("listbox", { name: "Manual trigger" }).getByRole("option");
  await expect(options).toHaveCount(3);
  const symbolLeft = async (n: number) => (await options.nth(n).locator("span").nth(2).boundingBox())!.x;
  expect(await symbolLeft(0)).toBe(await symbolLeft(1));

  await options.filter({ hasText: "Go" }).click();
  await expect(popout.getByRole("listbox")).toBeHidden();
  await popout.getByRole("button", { name: "Fire once" }).click();
});

test("plays a sound and rewards the players from the pop-out", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(PLAY);
  const opened = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Pop out" }).click();
  const popout = await opened;

  await popout.getByRole("combobox", { name: "Sound" }).selectOption("bells");
  await popout.getByRole("button", { name: "Play sound" }).click();
  await popout.getByRole("combobox", { name: "Reward" }).selectOption("stars");
  await popout.getByRole("button", { name: "Reward players" }).click();
  await expect(popout.getByRole("combobox", { name: "Sound" }).getByRole("option")).not.toContainText([
    "title-background",
  ]);
  expect(errors).toEqual([]);
});
