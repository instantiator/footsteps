import { expect, test, type Page } from "@playwright/test";

/** An element's drawn centre and size, in page pixels. */
const drawn = (page: Page, selector: string) =>
  page.locator(selector).evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2, width, height };
  });

test("a collected ring turns about where it's drawn and spins away off the scene, and the next comes a moment later; stars burst from the player", async ({
  page,
}) => {
  await page.goto("/game/rules-demo/play?noCamera=true&skipResets=true");
  await page.locator("#demo-title").click();
  await page.locator("#stage-link-rings").click();
  await expect(page.locator(".ring-near")).toBeAttached({ timeout: 15_000 });

  // Its pivot (its transform-origin, from its layout position) is on the ring as drawn, not the scene's corner
  const ring = await drawn(page, ".ring");
  const pivot = await page.locator(".ring").evaluate((element: HTMLElement) => {
    const parent = element.offsetParent!.getBoundingClientRect();
    const [x, y] = getComputedStyle(element).transformOrigin.split(" ").map(parseFloat);
    return { x: parent.left + element.offsetLeft + x, y: parent.top + element.offsetTop + y };
  });
  expect(Math.abs(pivot.x - ring.x)).toBeLessThan(ring.width);
  expect(Math.abs(pivot.y - ring.y)).toBeLessThan(ring.height);

  const near = (await page.locator(".ring-near").boundingBox())!;
  await page.mouse.move(near.x + near.width / 2, near.y + near.height / 2, { steps: 6 });
  await expect(page.locator(".rings-scroll")).toHaveText("Collected 1 ring");
  // Stars burst from the mouse, which is the player here, and partycles draws them in a layer of its own
  const burst = page.locator("[id^=reward-burst-]");
  await expect(burst).toHaveCount(1);
  const start = await burst.evaluate((element: HTMLElement) => ({
    x: parseFloat(element.style.left),
    y: parseFloat(element.style.top),
  }));
  const mouse = await drawn(page, ".mouse-feet-avatar");
  expect(Math.hypot(start.x - mouse.x, start.y - mouse.y)).toBeLessThan(ring.width);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          [...document.body.children].filter(
            (layer) => layer.childElementCount > 0 && (layer as HTMLElement).style.zIndex === "9999",
          ).length,
      ),
    )
    .toBe(1);
  // The next ring waits a moment before it fades in
  await expect(page.locator(".ring")).toHaveCount(0);
  const sceneTop = await page
    .locator(".ring-gone")
    .evaluate((element) => element.closest(".sceneBox")!.getBoundingClientRect().top);
  await expect
    .poll(async () => {
      const gone = await drawn(page, ".ring-gone");
      return gone.y + gone.height / 2;
    })
    .toBeLessThan(sceneTop);
  await expect(page.locator(".ring")).toHaveCount(1);
});
