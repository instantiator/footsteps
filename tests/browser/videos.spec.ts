import { expect, test, type Page } from "@playwright/test";
import type { GameData } from "../../src/entities/data/GameData";
import type { GameRepository } from "../../src/entities/GameRepository";
import type { GameTransitionType } from "../../src/entities/data/scenes/GameTransitionData";

/**
 * The rules demo's Videos stage, with the test's changes, played by mouse-feet (no camera). Motion is reduced unless
 * asked for, so scene changes are immediate: input waits while one runs.
 */
const openVideos = async (
  page: Page,
  change: (videos: GameData["stages"][number]) => void = () => {},
  motion = false,
) => {
  if (!motion) await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/game-repository.json", async (route) => {
    const response = await route.fetch();
    const repository = (await response.json()) as GameRepository;
    change(repository.games["rules-demo"].stages.find(({ id }) => id === "videos")!);
    await route.fulfill({ response, json: repository });
  });
  await page.goto("/game/rules-demo/play?noCamera=true");
  await page.locator("#demo-title").click();
  await page.locator("#stage-link-videos").click();
};

/** The z-index an element computes to. */
const zIndexOf = (page: Page, selector: string) =>
  page.locator(selector).evaluate((element) => Number(getComputedStyle(element).zIndex));

test("sorts the person's video among the players by depth, as any floor item", async ({ page }) => {
  await openVideos(page, (videos) => videos.challenges.splice(0, 1));
  await expect(page.locator("#npc")).toBeVisible({ timeout: 15_000 });
  const npc = await zIndexOf(page, "#npc");
  const box = (await page.locator("#npc").boundingBox())!;

  // Just above the video's foot is the floor behind it; the mat is in front of it
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.9);
  await expect.poll(() => zIndexOf(page, ".mouse-feet-avatar")).toBeLessThan(npc);
  await page.locator("#npc-mat").hover({ position: { x: 10, y: 10 }, force: true });
  await expect.poll(() => zIndexOf(page, ".mouse-feet-avatar")).toBeGreaterThan(npc);
});

test("moves on from a cut-scene as its video ends", async ({ page }) => {
  // Playwright's Chromium can't decode H.264, so the cut-scene plays the person's WebM here
  await openVideos(page, (videos) => {
    videos.challenges = [videos.challenges[2], videos.challenges[1]];
  });
  await page.route("**/videos/cutscene.mp4", (route) =>
    route.fulfill({ path: "public/games/rules-demo/videos/npc.webm", contentType: "video/webm" }),
  );
  await expect(page.locator("#cutscene")).toBeVisible({ timeout: 15_000 });
  await expect(page.locator("#npc-mat")).toBeAttached({ timeout: 20_000 });
});

for (const type of ["fade", "fade-direct", "slide", "static", "static-direct"] satisfies GameTransitionType[]) {
  test(`changes scene by ${type}, leaving nothing of the transition behind`, async ({ page }) => {
    await openVideos(
      page,
      (videos) => {
        videos.challenges.splice(0, 1);
        videos.challenges[1].scenes[0].transition = { type, durationMs: 600 };
      },
      true,
    );
    await expect(page.locator("#npc-done")).toBeVisible({ timeout: 15_000 });
    await page.locator("#npc-done").click();
    await expect(page.locator(".sceneTransitionCover")).toBeAttached();
    await expect(page.locator("#cutscene")).toBeVisible();
    await expect(page.locator(".sceneTransitionCover")).toHaveCount(0);
    await expect(page.locator("#npc")).toHaveCount(0);
  });
}
