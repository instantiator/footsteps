import type { Page } from "@playwright/test";
import { expect, test, pauseClock } from "./fixtures/test";
import { standOnStart } from "./fixtures/resetStart";

/** An element's drawn centre and size, in page pixels. */
const drawn = (page: Page, selector: string) =>
  page.locator(selector).evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2, width, height };
  });

/**
 * Opens Party games without the camera, so it plays by mouse-feet, with motion reduced as for the demo, and stands on
 * its overview's Start.
 */
const openParty = async (page: Page) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/game/party-games/play?noCamera=true");
  await standOnStart(page);
  await expect(page.locator("#stage-link-rings")).toBeVisible({ timeout: 10_000 });
};

/** Moves the mouse to the middle of an element. */
const moveTo = async (page: Page, selector: string) => {
  const box = (await page.locator(selector).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
};

test("the overview asks for Start first, then standing on a game's tile a moment enters it", async ({ page }) => {
  await openParty(page);
  await moveTo(page, "#stage-link-sliding-things");
  await expect(page.locator("#reset-message")).toHaveText(/Stand on Start/, { timeout: 5000 });
  await expect(page.locator("#stage-link-rings")).toHaveCount(0);
});

test("a collected ring turns about where it's drawn and spins away off the scene, and the next comes a moment later; stars burst from the player", async ({
  page,
}) => {
  await page.goto("/game/party-games/play?noCamera=true&skipResets=true");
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

  // Watched in the page, as a loaded machine is slow to look: whether partycles drew stars in a layer of its own, and
  // how long after the ring goes the next comes
  const watch = await page.evaluateHandle(() => {
    let stars = false;
    return {
      stars: () => stars,
      ms: new Promise<number>((resolve) => {
        let goneAt = 0;
        const observer = new MutationObserver(() => {
          stars ||= [...document.body.children].some(
            (layer) => layer.childElementCount > 0 && (layer as HTMLElement).style.zIndex === "9999",
          );
          const rings = document.querySelectorAll(".ring").length;
          if (rings === 0 && !goneAt) goneAt = performance.now();
          if (rings > 0 && goneAt) {
            observer.disconnect();
            resolve(performance.now() - goneAt);
          }
        });
        observer.observe(document.body, { childList: true, subtree: true, attributeFilter: ["style"] });
      }),
    };
  });
  const near = (await page.locator(".ring-near").boundingBox())!;
  await page.mouse.move(near.x + near.width / 2, near.y + near.height / 2, { steps: 6 });
  await expect(page.locator(".rings-scroll")).toHaveText("Collected 1 ring");
  // Stars burst from the mouse, which is the player here
  const burst = page.locator("[id^=reward-burst-]");
  await expect(burst).toHaveCount(1);
  const start = await burst.evaluate((element: HTMLElement) => ({
    x: parseFloat(element.style.left),
    y: parseFloat(element.style.top),
  }));
  const mouse = await drawn(page, ".mouse-feet-avatar");
  expect(Math.hypot(start.x - mouse.x, start.y - mouse.y)).toBeLessThan(ring.width);
  // It leaves the scene by whichever edge its random direction reaches first
  await expect
    .poll(() =>
      page.locator(".ring-gone").evaluate((element) => {
        const scene = element.closest(".sceneBox")!.getBoundingClientRect();
        const { x, y, width, height } = element.getBoundingClientRect();
        const [cx, cy] = [x + width / 2, y + height / 2];
        return cx < scene.left || cx > scene.right || cy < scene.top || cy > scene.bottom;
      }),
    )
    .toBe(true);
  // The next ring waits a moment (800 ms) before it fades in
  await expect(page.locator(".ring")).toHaveCount(1);
  expect(await watch.evaluate(({ ms }) => ms)).toBeGreaterThan(700);
  expect(await watch.evaluate(({ stars }) => stars())).toBe(true);
});

test.describe("ring collection", () => {
  /** Moves the clock on until the next ring has come, as its wait may start a little after the collection. */
  const awaitRing = async (page: Page, index: number) =>
    expect
      .poll(async () => {
        await page.clock.runFor(200);
        return page.locator(`#ring-${index}`).count();
      })
      .toBe(1);

  /** Opens the stage under a controllable clock, stands on Start, and runs out the 3-2-1 for the first ring. */
  const startRings = async (page: Page) => {
    await page.clock.install();
    await openParty(page);
    await page.locator("#stage-link-rings").click();
    await standOnStart(page);
    await expect(page.locator("#reset-count")).toBeVisible();
    await page.clock.runFor(4000);
    await expect(page.locator("#ring-0")).toBeVisible();
    // From here only the test moves time
    await pauseClock(page);
  };

  test("collects a ring by standing near it; the score rises and a new ring appears elsewhere", async ({ page }) => {
    await startRings(page);
    await expect(page.locator(".rings-scroll")).toHaveText("Collected 0 rings");
    const first = (await page.locator("#ring-0").boundingBox())!;

    await moveTo(page, "#ring-near-0");

    await expect(page.locator(".rings-scroll")).toHaveText("Collected 1 ring");
    // Off the next ring, which can land under the mouse, so it isn't collected too
    await page.mouse.move(5, 5);
    // The next ring comes a moment later
    await expect(page.locator("#ring-1")).toHaveCount(0);
    await awaitRing(page, 1);
    await expect(page.locator("#ring-1")).toBeVisible();
    await expect(page.locator("#ring-0")).toHaveCount(0);
    const second = (await page.locator("#ring-1").boundingBox())!;
    expect(Math.abs(second.x - first.x) + Math.abs(second.y - first.y)).toBeGreaterThan(1);
  });

  test("the collected ring spins away", async ({ page }) => {
    await startRings(page);

    await moveTo(page, "#ring-near-0");

    const gone = page.locator("#ring-gone-1");
    await expect(gone).toBeVisible();
    const start = (await gone.boundingBox())!;
    await page.clock.runFor(100);
    await expect.poll(() => gone.evaluate((element) => element.getAnimations().length)).toBeGreaterThan(0);
    await expect
      .poll(
        async () =>
          Math.abs((await gone.boundingBox())!.x - start.x) + Math.abs((await gone.boundingBox())!.y - start.y),
      )
      .toBeGreaterThan(20);
  });

  test("every collected ring spins away, not only the first", async ({ page }) => {
    await startRings(page);
    for (let collected = 1; collected <= 3; collected++) {
      await moveTo(page, `#ring-near-${collected - 1}`);
      await page.clock.runFor(100);
      const gone = page.locator(`#ring-gone-${collected}`);
      await expect(gone).toBeAttached();
      await expect.poll(() => gone.evaluate((element) => element.getAnimations().length)).toBeGreaterThan(0);
      // Off the new ring, which comes a moment later, so the next move is a fresh step onto it
      await page.mouse.move(5, 5);
      await awaitRing(page, collected);
    }
  });

  test("the timer counts down from 30, a second at a time", async ({ page }) => {
    await startRings(page);
    const before = Number(await page.locator(".rings-timer").textContent());
    expect(before).toBeLessThanOrEqual(30);

    await page.clock.runFor(5000);

    await expect(page.locator(".rings-timer")).toHaveText(String(before - 5));
  });

  test("at 0 the ring goes and the score shows large, then the stage completes after 10 s", async ({ page }) => {
    await startRings(page);
    await moveTo(page, "#ring-near-0");
    // Off the next ring, which can land under the mouse, so it isn't collected too
    await page.mouse.move(5, 5);
    await awaitRing(page, 1);

    await page.clock.runFor(31_000);

    await expect(page.locator("#rings-final")).toHaveText("1");
    await expect(page.locator(".ring, .ring-gone").filter({ visible: true })).toHaveCount(0);
    await page.clock.runFor(10_500);
    // Back on the overview, which asks for Start again before its tiles
    await standOnStart(page);
    await page.clock.runFor(4000);
    await expect(page.locator("#stage-link-rings")).toHaveClass(/completed/);
  });
});
