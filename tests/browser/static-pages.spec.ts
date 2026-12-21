import { installReactCommitCounter } from "./fixtures/reactCommits";
import { expect, test } from "./fixtures/test";

// The static build only: the dev server renders each request itself, so it has no prerendered page to get wrong
test.skip(process.env.E2E_STATIC !== "1", "only meaningful against the static build (E2E_STATIC=1)");

for (const path of [
  "/setup",
  "/replay",
  "/scene-renderer/calibrate",
  "/game/magic-trifle/play",
  "/game/magic-trifle/play?debug=true",
]) {
  test(`serves ${path} as GitHub Pages does, and it hydrates`, async ({ page, consoleLog }) => {
    await installReactCommitCounter(page);
    await page.goto(path);

    const [route, query = ""] = path.split("?");
    expect(new URL(page.url()).pathname).toBe(`${route}/`);
    expect(new URL(page.url()).search).toBe(query ? `?${query}` : "");
    // Hydration has finished once React has committed
    await expect.poll(() => page.evaluate(() => window.__reactCommits)).toBeGreaterThan(0);
    expect(consoleLog.filter((entry) => entry.type === "pageerror")).toEqual([]);
  });
}

test("answers an address with nothing at it with the 404 page, which hydrates", async ({
  page,
  consoleLog,
  expectConsole,
}) => {
  expectConsole(/Failed to load resource: .* 404/);
  await installReactCommitCounter(page);
  const response = await page.goto("/no-such-page");

  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("There's nothing at this address.");
  await expect.poll(() => page.evaluate(() => window.__reactCommits)).toBeGreaterThan(0);
  expect(consoleLog.filter((entry) => entry.type === "pageerror")).toEqual([]);
});
