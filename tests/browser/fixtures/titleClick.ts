import { expect, type Page } from "@playwright/test";

/**
 * Clicks Nanny's Magic Trifle's title, to move on to its stages. The click is forced, as the title takes no pointer
 * while the game's scenes change. Forcing skips Playwright's wait for the element to be drawn, and the title is an
 * image with no height until it loads, so this waits for its height first: a click before that misses ("Element is
 * outside of the viewport").
 */
export const clickTitle = async (page: Page): Promise<void> => {
  const title = page.locator("#magic-trifle-title");
  await expect.poll(async () => (await title.boundingBox())?.height ?? 0).toBeGreaterThan(0);
  await title.click({ force: true });
};
