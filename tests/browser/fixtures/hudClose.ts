import { expect, type Page } from "@playwright/test";

/** Waits until the HUD's Close would close a stage, so one is open; Close asks, and the question is cancelled. */
export const expectStageOpen = (page: Page) =>
  expect(async () => {
    let question = "";
    page.once("dialog", (dialog) => {
      question = dialog.message();
      void dialog.dismiss();
    });
    await page.getByRole("button", { name: "Close" }).click();
    expect(question).toBe("Close this stage?");
  }).toPass({ timeout: 30_000 });
