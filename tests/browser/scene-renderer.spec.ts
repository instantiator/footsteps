import { expect, test } from "./fixtures/test";

/** The scene renderer: pasted HTML plays as a 2.5D scene, with the validator's messages beside it. */
test("renders the starter scene's floor item on the floor, and lists problems in pasted HTML", async ({
  page,
  expectConsole,
}) => {
  expectConsole(/#stone: data-depth is no longer supported/);
  await page.goto("/scene-renderer");
  const door = page.locator("#scene-pane #far-door");
  await expect(door).toBeVisible();
  await expect(page.locator("#scene-pane .floorScene")).toBeVisible();
  // Placed far back, the door is drawn smaller than its layout size
  await expect
    .poll(() => door.evaluate((element: HTMLElement) => element.getBoundingClientRect().width / element.offsetWidth))
    .toBeLessThan(0.95);
  if (process.env.SCENE_RENDERER_SHOT) await page.screenshot({ path: process.env.SCENE_RENDERER_SHOT });

  // Each tab's messages are listed under it
  const messages = page.getByRole("list", { name: "Interaction messages" });
  await page.getByRole("tab", { name: "Interaction (HTML)" }).click();
  await page.getByLabel("Interaction HTML").fill('<div id="stone" data-depth="2">A stone</div>');
  await expect(page.locator("#scene-pane #stone")).toHaveText("A stone");
  await expect(messages.locator(".problem")).toContainText("data-depth is no longer supported");
  await expect(page.getByRole("tab", { name: "Interaction (HTML) · 1" })).toBeVisible();

  // The floor outline is the debug overlay, off until asked for
  const overlay = page.locator('#scene-pane [data-testid="floor-overlay"]');
  await expect(overlay).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Show floor" }).check();
  await expect(overlay).toBeVisible();

  const wrap = page.getByRole("checkbox", { name: "Wrap lines" });
  await expect(page.getByLabel("Interaction HTML")).toHaveCSS("white-space", "pre");
  await wrap.check();
  await expect(page.getByLabel("Interaction HTML")).toHaveCSS("white-space", "pre-wrap");

  await page.getByLabel("Interaction HTML").fill('<div class="left-wall" data-fill-width></div>');
  await expect(messages.locator(".warning")).toContainText("data-fill-width does nothing here");
});

test("lists the game's warning of a floor item in a stacking context of its own under the Interaction tab", async ({
  page,
  expectConsole,
}) => {
  const warning = "div.fade sets opacity, so div#post can't sort among the players: move it onto the item itself";
  expectConsole(new RegExp(warning));
  await page.goto("/scene-renderer");
  await expect(page.locator("#scene-pane #far-door")).toBeVisible();

  // Set by the stylesheet, so only the game sees it as it plays
  await page.getByRole("tab", { name: "Stylesheet (CSS)" }).click();
  await page.getByLabel("Scene CSS").fill(".fade { opacity: 0.5 }");
  await page.getByRole("tab", { name: "Interaction (HTML)" }).click();
  await page.getByLabel("Interaction HTML").fill('<div class="fade"><div id="post" data-floor-y="50">Post</div></div>');
  await expect(page.getByRole("list", { name: "Interaction messages" }).locator(".warning")).toHaveText(
    `Warning: ${warning}`,
  );
});

test("restyles the playing scene from the Stylesheet tab, keeping both texts across tabs", async ({ page }) => {
  await page.goto("/scene-renderer");
  const door = page.locator("#scene-pane #far-door");
  await expect(door).toBeVisible();
  const before = await door.elementHandle();

  await page.getByRole("tab", { name: "Stylesheet (CSS)" }).click();
  await expect(page).not.toHaveURL(/#/);
  await page.getByLabel("Scene CSS").fill("#far-door { background: rgb(1, 2, 3) !important; }");
  await expect(door).toHaveCSS("background-color", "rgb(1, 2, 3)");
  // The same element, so the scene wasn't started again
  expect(await before!.evaluate((element) => element.isConnected)).toBe(true);

  await page.getByRole("tab", { name: "Interaction (HTML)" }).click();
  await expect(page.getByLabel("Interaction HTML")).toHaveValue(/id="far-door"/);
  await page.getByRole("tab", { name: "Stylesheet (CSS)" }).click();
  await expect(page.getByLabel("Scene CSS")).toHaveValue(/rgb\(1, 2, 3\)/);
});

test("plays rules and starting state from the rules tab, and keeps the last that worked while they're broken", async ({
  page,
}) => {
  await page.goto("/scene-renderer");
  await page.getByRole("tab", { name: "Overlay (HTML)" }).click();
  await page
    .getByLabel("Overlay HTML")
    .fill('<button id="add" style="position: absolute; left: 10%; top: 10%">Add</button><p id="count">{{state.n}}</p>');
  await page.getByRole("tab", { name: "Rules (JSON)" }).click();
  const rules = {
    initialState: { n: 5 },
    rules: [{ on: { interact: ["click"], target: "#add" }, do: [{ set: { n: "state.n + 1" } }] }],
  };
  await page.getByLabel("Scene rules").fill(JSON.stringify(rules));
  const count = page.locator("#scene-pane #count");
  await expect(count).toHaveText("5");
  await page.locator("#scene-pane #add").click();
  await expect(count).toHaveText("6");

  await page.getByLabel("Scene rules").fill("{ broken");
  await expect(page.getByRole("list", { name: "Rules messages" })).toContainText("the rules don't work");
  await expect(count).toHaveText("6"); // still playing, not started again
});
