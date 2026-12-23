import { expect, type Page } from "@playwright/test";

/** Opens the HUD's menu, unless it is already open. */
export const openMenu = async (page: Page): Promise<void> => {
  const picker = page.getByRole("combobox", { name: "Pick a scene" });
  if (await picker.isVisible()) return;
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await expect(picker).toBeVisible();
};

/** Goes to the scene whose label in the HUD's list matches, accepting the question it asks. */
export const goToScene = async (page: Page, label: RegExp): Promise<void> => {
  await openMenu(page);
  const picker = page.getByRole("combobox", { name: "Pick a scene" });
  const value = await picker.locator("option", { hasText: label }).first().getAttribute("value");
  await picker.selectOption(value!);
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Go to scene" }).click();
};

/** Fires the shown scenes' manual trigger with this name, once. */
export const fire = async (page: Page, name: string): Promise<void> => {
  await openMenu(page);
  await page.getByRole("button", { name: /^Manual trigger:/ }).click();
  await page.getByRole("listbox", { name: "Manual trigger" }).getByRole("option", { name, exact: true }).click();
  await page.getByRole("button", { name: "Fire once" }).click();
};

/** Submits a keyword, as the operator types one. */
export const submitKeyword = async (page: Page, keyword: string): Promise<void> => {
  await openMenu(page);
  await page.getByRole("textbox", { name: "Keyword" }).fill(keyword);
  await page.getByRole("button", { name: "Submit" }).click();
};

/** Completes the challenges on screen from the HUD. */
export const completeChallenge = async (page: Page): Promise<void> => {
  await openMenu(page);
  await page.getByRole("button", { name: "Complete challenge" }).click();
};
