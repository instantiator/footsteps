import type { Page } from "@playwright/test";
import { expect, test, pauseClock } from "./fixtures/test";
import { recordPlays, timesPlayed } from "./fixtures/audio";

/** An element's drawn centre and size, in page pixels. */
const drawn = (page: Page, selector: string) =>
  page.locator(selector).evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x: x + width / 2, y: y + height / 2, width, height };
  });

/** The number the timer shows. */
const timerShown = async (page: Page): Promise<number> => Number(await page.locator(".sliding-timer").textContent());

/** Each shape's floor depth and the z-index it is drawn at, in the order they came. */
const shapeDepths = (page: Page) =>
  page.locator(".slide-shape").evaluateAll((shapes) =>
    shapes.map((shape) => ({
      y: Number(shape.getAttribute("data-floor-y")),
      z: Number(getComputedStyle(shape).zIndex),
    })),
  );

/** Opens the stage, skipping its start, with the mouse's feet parked in the bottom right corner, off every rail. */
const openStage = async (page: Page) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/game/party-games/play?noCamera=true&skipResets=true");
  await page.locator("#stage-link-sliding-things").click();
  await page.mouse.move(1275, 715);
  await expect(page.locator(".slide-shape").first()).toBeAttached({ timeout: 15_000 });
};

/** The id of the first shadow out on the floor, a little way past its back edge, once there is one. */
const shadowOnFloor = async (page: Page): Promise<string> => {
  const floorTop = (await page.locator(".rings-floor").boundingBox())!.y;
  let id = "";
  await expect
    .poll(async () => {
      id = await page.evaluate(
        (top) =>
          [...document.querySelectorAll(".slide-shadow")].find(
            (shadow) => shadow.getBoundingClientRect().top > top + 60,
          )?.id ?? "",
        floorTop,
      );
      return id;
    })
    .not.toBe("");
  return id;
};

test.describe("sliding things hero", () => {
  test("the timer, in the overlay, draws over a shape that slides under it, with no z-index set by the game", async ({
    page,
  }) => {
    await openStage(page);
    await expect(page.locator(".sceneTransitionCover")).toHaveCount(0);
    const timer = await drawn(page, ".sliding-timer");
    const shape = page.locator(".slide-shape").first();
    const { x, y } = await drawn(page, ".slide-shape >> nth=0");
    // Carried over the timer, as a slide would carry it at the front of the floor
    await shape.evaluate((element, by) => (element.style.translate = `${by.x}px ${by.y}px`), {
      x: timer.x - x,
      y: timer.y - y,
    });
    await page.addStyleTag({ content: "* { pointer-events: auto !important; }" });
    const order = await page.evaluate(
      ({ x, y }) =>
        document
          .elementsFromPoint(x, y)
          .map((element) => element.className)
          .filter((name) => /sliding-timer|slide-shape/.test(String(name))),
      timer,
    );
    expect(order[0]).toMatch(/sliding-timer/);
    expect(order.some((name) => /slide-shape/.test(String(name)))).toBe(true);
    expect(await page.locator(".sliding-timer").evaluate((element) => getComputedStyle(element).zIndex)).toBe("auto");
  });

  test("four rails run from the front of the floor back towards the horizon", async ({ page }) => {
    await openStage(page);
    const floor = (await page.locator(".rings-floor").boundingBox())!;
    const rails = await page
      .locator(".sliding-rail")
      .evaluateAll((all) => all.map((rail) => rail.getBoundingClientRect()));
    expect(rails).toHaveLength(4);
    for (const rail of rails) {
      expect(rail.top).toBeLessThan(floor.y - floor.height / 2);
      expect(rail.bottom).toBeGreaterThanOrEqual(floor.y + floor.height - 1);
    }
  });

  test("a shape comes from far away, growing as it slides, and goes once it has passed the front", async ({ page }) => {
    await page.clock.install();
    await openStage(page);
    // From here only the test moves time, so a slow machine can't miss the slide
    await pauseClock(page);
    const id = await page.locator(".slide-shape").first().getAttribute("id");
    const far = await drawn(page, `#${id}`);
    await expect(async () => {
      await page.clock.runFor(250);
      expect((await drawn(page, `#${id}`)).width).toBeGreaterThan(far.width * 2);
    }).toPass();
    await page.clock.runFor(10_000);
    await expect(page.locator(`#${id}`)).toHaveCount(0);
    await expect(page.locator(".rings-scroll")).toHaveText("Hit 0 shapes");
  });

  test("a shape rides at 2/3 of waist height, and it and its shadow turn half see-through at the front, then fade", async ({
    page,
  }) => {
    await openStage(page);
    const id = (await page.locator(".slide-shape").first().getAttribute("id"))!;
    const lift = Number(await page.locator(`#${id}`).getAttribute("data-floor-height"));
    expect(lift).toBeGreaterThan(0);
    // Each item's fade, stopped at points along its slide, which runs linearly from y -150 to 130 (the front is 100)
    const opacityAt = (selector: string, share: number) =>
      page.locator(selector).evaluate((element, at) => {
        const fade = element
          .getAnimations()
          .find((animation) => (animation as CSSAnimation).animationName === "slide-pass")!;
        const duration = Number(fade.effect!.getTiming().duration);
        const slideMs = parseFloat(getComputedStyle(element).getPropertyValue("--slide-ms"));
        // The shadow's appearing, still under way on a new shadow, would cover the fade
        for (const other of element.getAnimations()) if (other !== fade) other.finish();
        fade.pause();
        fade.currentTime = duration * at;
        return { duration, slideMs, opacity: Number(getComputedStyle(element).opacity) };
      }, share);
    const shadow = id.replace("slide-shape-", "slide-shadow-");
    for (const selector of [`#${id}`, `#${shadow}`]) {
      const before = await opacityAt(selector, 0.85);
      expect(before.duration).toBe(before.slideMs);
      expect(before.opacity).toBe(1);
      const past = (await opacityAt(selector, 0.95)).opacity;
      expect(past).toBeGreaterThan(0);
      expect(past).toBeLessThan(0.5);
    }
  });

  test("a shape just past the front can still be hit, but not once it is well past", async ({ page }) => {
    await page.clock.install();
    await openStage(page);
    await pauseClock(page);
    const scroll = page.locator(".rings-scroll");
    const id = (await page.locator(".slide-shadow").first().getAttribute("id"))!;
    const depth = async () => Number(await page.locator(`#${id}`).getAttribute("data-floor-y"));
    /** Runs time on until the shadow is past a depth, then stands as near it as the floor's front allows. */
    const standBy = async (y: number) => {
      while ((await depth()) < y) await page.clock.runFor(20);
      const floor = (await page.locator(".rings-floor").boundingBox())!;
      const at = await drawn(page, `#${id}`);
      await page.mouse.move(at.x, Math.min(at.y, floor.y + floor.height - 2));
      for (let frame = 0; frame < 5; frame++) await page.clock.runFor(20);
    };
    await standBy(118);
    await expect(scroll).toHaveText("Hit 0 shapes");
    await page.mouse.move(1275, 715);

    const next = (await page.locator(".slide-shadow").last().getAttribute("id"))!;
    expect(next).not.toBe(id);
    const nearDepth = async () => Number(await page.locator(`#${next}`).getAttribute("data-floor-y"));
    while ((await nearDepth()) < 103) await page.clock.runFor(20);
    const at = await drawn(page, `#${next}`);
    const floor = (await page.locator(".rings-floor").boundingBox())!;
    await page.mouse.move(at.x, Math.min(at.y, floor.y + floor.height - 2));
    await expect(async () => {
      await page.clock.runFor(20);
      await expect(scroll).not.toHaveText("Hit 0 shapes", { timeout: 100 });
    }).toPass({ timeout: 10_000 });
  });

  test("stepping onto a shape's shadow scores it with a chime, sparks burst where the foot touched, and it goes", async ({
    page,
  }) => {
    await recordPlays(page);
    await openStage(page);
    // A shadow slides on while the pointer travels, so follow one until a hit lands; on a slow machine it can pass
    // the front first, so then follow the next. Two can land together, so any score counts.
    const scroll = page.locator(".rings-scroll");
    let shadow = "";
    let at = { x: 0, y: 0, width: 0, height: 0 };
    await expect(async () => {
      if ((await scroll.textContent()) === "Hit 0 shapes") {
        shadow = await shadowOnFloor(page);
        at = await drawn(page, `#${shadow}`);
        expect(at.width).toBeGreaterThan(0); // not one only just drawn
        await page.mouse.move(at.x, at.y, { steps: 2 });
      }
      await expect(scroll).not.toHaveText("Hit 0 shapes", { timeout: 300 });
    }).toPass({ timeout: 30_000 });
    await page.mouse.move(1275, 715); // off the rails, so no more land
    await expect.poll(() => timesPlayed(page, /chime/)).toBeGreaterThan(0);
    expect(await timesPlayed(page, /pop/)).toBe(0);
    const shape = shadow.replace("slide-shadow-", "slide-shape-");
    const start = await page
      .locator("[id^=reward-burst-]")
      .first()
      .evaluate((element: HTMLElement) => ({
        x: parseFloat(element.style.left),
        y: parseFloat(element.style.top),
      }));
    // From the shadow, where the foot touched, which slid on a little before the hit
    expect(Math.hypot(start.x - at.x, start.y - at.y)).toBeLessThan(at.width * 2);
    await expect(page.locator(`#${shape}`)).toHaveCount(0);
  });

  test("a shape behind another is drawn behind it all the way down the rails", async ({ page }) => {
    await page.clock.install();
    await openStage(page);
    await pauseClock(page);
    // Each comes after those in front of it, so stacked by when they came the later ones would cover the nearer. Its
    // z-index is placed a frame behind its slide, about a floor unit, so close pairs are left out, as is a shape just
    // spawned, which has none until its first frame
    let compared = 0;
    for (let step = 0; step < 40; step++) {
      await page.clock.runFor(250);
      const shapes = (await shapeDepths(page)).filter(({ z }) => Number.isFinite(z));
      for (const near of shapes)
        for (const far of shapes)
          if (far.y < near.y - 3 && near.y < 100) {
            expect(far.z).toBeLessThan(near.z);
            compared++;
          }
    }
    expect(compared).toBeGreaterThan(0);
  });

  test("the timer counts down from 60, and at 0 the shapes go and the score shows large", async ({ page }) => {
    await page.clock.install();
    await openStage(page);
    // From here only the test moves time
    await pauseClock(page);
    let last = await timerShown(page);
    expect(last).toBeLessThanOrEqual(60);
    for (let elapsed = 10; elapsed <= 50; elapsed += 10) {
      await page.clock.runFor(10_000);
      const now = await timerShown(page);
      expect(now).toBeGreaterThan(0);
      expect(now).toBeLessThan(last);
      expect(await page.locator(".slide").count()).toBeGreaterThan(0);
      last = now;
    }

    await page.clock.runFor(15_000); // to 65 s

    await expect(page.locator(".sliding-timer, .slide")).toHaveCount(0);
    await expect(page.locator("#sliding-final")).toHaveText("0");
  });
});
