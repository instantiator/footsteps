import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";
import { clickTitle } from "./fixtures/titleClick";
import { expectStageOpen } from "./fixtures/hudClose";
import { MODEL_TIMEOUT, openCameraGame } from "./fixtures/cameraGame";
import { peoplePhotoUrls } from "./fixtures/people/people";
import { patchGame } from "./fixtures/patchRepository";

const streamCount = (page: Page) => page.evaluate(() => window.__fakeCamera.streams.length);
const trackState = (page: Page, index: number) =>
  page.evaluate((i) => window.__fakeCamera.streams[i]?.getVideoTracks()[0]?.readyState, index);
const drawCount = (page: Page) => page.evaluate(() => window.__cameraDraws);

/** The canvas that shows the camera layer is running; each player found gets their own, in a wrapper. */
const characterLayer = (page: Page) => page.locator("#character-canvas-container > canvas");

const silhouetteCanvas = (page: Page) => page.locator("#character-canvas-container .player canvas");
const preview = (page: Page) => page.locator("#character-camera-layer video");

test("shows the preview and runs the silhouette loop against the fake camera", async ({ page }) => {
  await openCameraGame(page);

  await expect(preview(page)).toBeVisible();
  await expect(characterLayer(page)).toBeAttached();
  await expect.poll(() => streamCount(page)).toBe(1);
  await expect(characterLayer(page)).toHaveAttribute("width", "640", { timeout: MODEL_TIMEOUT });
  await expect(characterLayer(page)).toHaveAttribute("height", "480", { timeout: MODEL_TIMEOUT });
  await expect.poll(() => drawCount(page), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(2);
});

test("tracks with the bundled model and font, without reaching Google", async ({ page }) => {
  const blocked: string[] = [];
  await page.route(/googleapis\.com|gstatic\.com/, (route) => {
    blocked.push(route.request().url());
    return route.abort("internetdisconnected");
  });
  await openCameraGame(page);

  await expect.poll(() => drawCount(page), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(2);
  expect(blocked).toEqual([]);
});

/** The bottom of the HUD, or of its menu while open, and the top of the preview, in screen pixels. */
const hudAndPreview = (page: Page) =>
  page.evaluate(() => {
    const bottom = (selector: string) => document.querySelector(selector)?.getBoundingClientRect().bottom ?? 0;
    const top = document.querySelector("#character-camera-layer")!.getBoundingClientRect().top;
    return { hudBottom: bottom("#hud-right"), previewTop: top };
  });

test("keeps the preview below the HUD's top-right bar, and its menu clear of it on the left", async ({ page }) => {
  await openCameraGame(page);
  await expect(preview(page)).toBeVisible();

  await expect
    .poll(async () => {
      const at = await hudAndPreview(page);
      return at.previewTop > at.hudBottom;
    })
    .toBe(true);
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.locator("#operator-menu")).toBeVisible();
  const menuRight = await page.locator("#operator-menu").evaluate((menu) => menu.getBoundingClientRect().right);
  expect(menuRight).toBeLessThan(await preview(page).evaluate((element) => element.getBoundingClientRect().left));
});

test("keeps the silhouette loop running when debug changes the mask type", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await openCameraGame(page);
  await expect.poll(() => drawCount(page), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(2);
  const before = await drawCount(page);

  // Switch the debug aids on from the HUD, as a developer would while the camera runs
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("checkbox", { name: "Debug mode" }).click();

  await expect(page.locator("#debug-overlay-container")).toBeVisible();
  await expect.poll(() => drawCount(page), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(before);
  await expect(characterLayer(page)).toBeAttached();
  expect(errors.filter((text) => /tensorflow|disposed/i.test(text))).toEqual([]);
});

test("hides the preview but keeps the camera running when the preview is off", async ({ page }) => {
  await openCameraGame(page, { preview: false });

  await expect(page.locator("#character-camera-layer")).toBeHidden();
  await expect(characterLayer(page)).toBeAttached();
  await expect.poll(() => drawCount(page), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(2);
  await expect.poll(() => streamCount(page)).toBe(1);
});

test("stops the camera on a camera-off scene, and reacquires it on return", async ({ page }) => {
  await openCameraGame(page, { cameraOffStage: "stage-1" });

  await page.emulateMedia({ reducedMotion: "reduce" }); // the title and stage links stop floating, so clicks wait for them
  await expect(characterLayer(page)).toBeAttached();
  await expect.poll(() => streamCount(page), { timeout: MODEL_TIMEOUT }).toBe(1);
  expect(await trackState(page, 0)).toBe("live");

  await page.locator("#magic-trifle-title").click();
  const stageLink = page.locator("#stages-link-stage-1");
  await expect(stageLink).toBeVisible(); // waits for the stepping-stone image, and the link's size
  await stageLink.click();

  await expect(page.locator("#character-canvas-container")).toHaveCount(0);
  await expect.poll(() => trackState(page, 0), { timeout: MODEL_TIMEOUT }).toBe("ended");

  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Close" }).click();

  await expect(characterLayer(page)).toBeAttached();
  await expect.poll(() => streamCount(page), { timeout: MODEL_TIMEOUT }).toBe(2);
  expect(await trackState(page, 1)).toBe("live");
});

test("turns a dialog's page when a camera player holds a hand over its arrow, and marks their hands", async ({
  page,
}) => {
  test.setTimeout(MODEL_TIMEOUT + 30_000);
  await openCameraGame(page, { cameraOnChallenges: true, photos: peoplePhotoUrls() });
  await page.locator("#magic-trifle-title").click();
  await page.locator("#stages-link-stage-1").click();
  await expect(characterLayer(page)).toBeAttached();
  await expect(page.getByLabel("Next page")).toBeVisible();
  await page.evaluate(() => window.__fakeCamera.setImage("photo:two-facing"));
  // The arrow fills the screen, so whichever hand the camera sees is over it
  await page.addStyleTag({
    content:
      '[aria-label="Next page"] { position: fixed !important; inset: 0 !important; z-index: 100000 !important; }',
  });

  await expect(page.locator(".camera-hand-marker:not([hidden])").first()).toBeAttached({ timeout: MODEL_TIMEOUT });
  await expect(page.getByLabel("Previous page")).toBeVisible({ timeout: MODEL_TIMEOUT });

  // The dialog is in the overlay; the camera preview draws over it, and the hand markers over both
  const zIndex = (selector: string) =>
    page.locator(selector).evaluate((element) => Number(getComputedStyle(element).zIndex));
  await expect(page.locator("#scene-overlay .dialogContainer")).toBeAttached();
  const [overlay, preview, markers] = await Promise.all([
    zIndex("#scene-overlay"),
    zIndex("#character-camera-layer"),
    zIndex(".camera-hand-markers"),
  ]);
  expect(preview).toBeGreaterThan(overlay);
  expect(markers).toBeGreaterThan(preview);
});

test("draws a challenge's scroll, paper and text, in front of the players", async ({ page }) => {
  await openCameraGame(page, { cameraOnChallenges: true });
  await clickTitle(page);
  const stageLink = page.locator("#stages-link-stage-1");
  await expect(stageLink).toBeVisible();
  await stageLink.click({ force: true });
  await expect(characterLayer(page)).toBeAttached();

  const text = page.locator("#scene-overlay p").first();
  await expect(text).toBeVisible();
  const box = (await text.boundingBox())!;
  // Top first: the text, then the paper, and only then the players' canvas. Hit-testing skips what takes no pointer
  // events, so everything takes them while it looks.
  await page.addStyleTag({ content: "* { pointer-events: auto !important; }" });
  const order = await page.evaluate(
    ({ x, y }) =>
      document.elementsFromPoint(x, y).map((element) => {
        if (element.closest("#character-canvas-container")) return "players";
        if (element instanceof HTMLElement && element.style.backgroundImage.includes("old-paper")) return "paper";
        return element.tagName === "P" ? "text" : "";
      }),
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
  const seen = order.filter((name, index) => name !== "" && order.indexOf(name) === index);
  expect(seen).toEqual(["text", "paper", "players"]);
});

test("switching the fake camera image changes the preview, proving the harness", async ({ page }) => {
  await openCameraGame(page);

  await expect(preview(page)).toBeVisible();
  await expect.poll(() => streamCount(page)).toBe(1);
  // Let the model and the video settle first, so the next captured frame is not held up by either
  await expect.poll(() => drawCount(page), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(2);

  /** A small sample of the preview's current frame, or empty until the video has one. */
  const samplePreview = () =>
    page.evaluate(() => {
      const video = document.querySelector<HTMLVideoElement>("#character-camera-layer video");
      if (!video || video.readyState < 2) return "";
      const sample = document.createElement("canvas");
      sample.width = 32;
      sample.height = 24;
      const context = sample.getContext("2d");
      if (!context) return "";
      context.drawImage(video, 0, 0, sample.width, sample.height);
      return sample.toDataURL();
    });

  await expect.poll(samplePreview, { timeout: MODEL_TIMEOUT }).not.toBe("");
  const before = await samplePreview();

  await page.evaluate(() => window.__fakeCamera.setImage("person"));

  await expect.poll(samplePreview, { timeout: MODEL_TIMEOUT }).not.toBe(before);
});

test("plays on by clicks when the camera is busy", async ({ page, expectConsole }) => {
  expectConsole(/^The camera could not start: NotReadableError: Could not start video source/);
  await openCameraGame(page);
  // Another app holding the camera: the permission is granted, but the device won't start
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("Could not start video source", "NotReadableError");
    };
  });
  await page.reload();

  await clickTitle(page);
  const stageLink = page.locator("#stages-link-stage-1");
  await expect(stageLink).toBeVisible();
  await expect(page.locator("#character-camera-layer")).toHaveCount(0);
  await stageLink.click({ force: true });

  await expectStageOpen(page);
});

/** How many of the silhouette canvas's pixels are partly see-through, as feathered edges are. */
const partlyClearPixels = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#character-canvas-container .player canvas");
    const pixels = canvas ? window.__readPixels(canvas) : [];
    let count = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0 && pixels[i] < 255) count++;
    return count;
  });

for (const featherPx of [3, 0]) {
  test(`draws the silhouette with ${featherPx ? "feathered" : "hard"} edges when cameraFeatherPx is ${featherPx}`, async ({
    page,
  }) => {
    test.setTimeout(MODEL_TIMEOUT + 30_000);
    await openCameraGame(page, { query: `?cameraFeatherPx=${featherPx}`, photos: peoplePhotoUrls() });
    await page.evaluate(() => window.__fakeCamera.setImage("photo:jumping-side-on"));
    await expect.poll(() => drawCount(page), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(2);

    if (featherPx) await expect.poll(() => partlyClearPixels(page), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(100);
    else {
      await page.waitForTimeout(2000); // long enough for the person to be found and drawn
      expect(await partlyClearPixels(page)).toBeLessThan(100); // only scaling's few soft pixels
    }
  });
}

/** How many of the first player's silhouette pixels are drawn: none once the model has lost them. */
const silhouettePixels = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#character-canvas-container .player canvas");
    const pixels = canvas ? window.__readPixels(canvas) : [];
    let count = 0;
    for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0) count++;
    return count;
  });

/**
 * Shows an empty room for a moment, as if the model lost the player, and gives the fewest silhouette pixels seen on
 * any animation frame meanwhile.
 */
const fewestPixelsWhileLost = (page: Page, lostMs: number) =>
  page.evaluate(async (ms) => {
    window.__fakeCamera.setImage("room");
    let fewest = Infinity;
    for (const until = performance.now() + ms; performance.now() < until;) {
      await new Promise(requestAnimationFrame);
      // A player the model has really lost has no canvas
      const canvas = document.querySelector<HTMLCanvasElement>("#character-canvas-container .player canvas");
      const pixels = canvas ? window.__readPixels(canvas) : [];
      let count = 0;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 0) count++;
      fewest = Math.min(fewest, count);
    }
    window.__fakeCamera.setImage("photo:jumping-side-on");
    return fewest;
  }, lostMs);

for (const holding of [true, false]) {
  test(`${holding ? "holds" : "drops"} a player the model loses for a moment when holding is ${holding ? "on" : "off"}`, async ({
    page,
  }) => {
    test.setTimeout(MODEL_TIMEOUT + 30_000);
    const query = holding ? "" : "?cameraHoldMs=0&cameraFadeMs=0";
    await openCameraGame(page, { query, photos: peoplePhotoUrls() });
    await page.evaluate(() => window.__fakeCamera.setImage("photo:jumping-side-on"));
    await expect.poll(() => partlyClearPixels(page), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(0); // found and drawn

    if (holding) expect(await fewestPixelsWhileLost(page, 250)).toBeGreaterThan(0);
    else {
      // Gone as soon as the model sees the empty room, however long its frames take
      await page.evaluate(() => window.__fakeCamera.setImage("room"));
      await expect.poll(() => silhouettePixels(page), { timeout: 10_000 }).toBe(0);
    }
  });
}

test("names each player's wrapper by number, and doesn't re-render the game while they stay in shot", async ({
  page,
}) => {
  test.setTimeout(MODEL_TIMEOUT + 30_000);
  await openCameraGame(page, { photos: peoplePhotoUrls() });
  await expect.poll(() => drawCount(page), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(2);
  await page.evaluate(() => window.__fakeCamera.setImage("photo:two-facing"));

  await expect(page.locator(".player-1")).toHaveCount(1, { timeout: MODEL_TIMEOUT });
  await expect(page.locator(".player-2")).toHaveCount(1);
  // Once settled (sooner or later, on a slower machine), 2 s pass with only the frame rate readout's commits, if any
  const commits = () => page.evaluate(() => window.__reactCommits);
  await expect
    .poll(
      async () => {
        const before = await commits();
        await page.waitForTimeout(2000);
        return (await commits()) - before;
      },
      { timeout: 30_000 },
    )
    .toBeLessThan(5);
});

test("lays each player's canvas exactly over the others", async ({ page }) => {
  await openCameraGame(page, { photos: peoplePhotoUrls() });
  await expect.poll(() => drawCount(page), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(2);
  await page.evaluate(() => window.__fakeCamera.setImage("photo:two-facing"));

  await expect(silhouetteCanvas(page)).toHaveCount(2, { timeout: MODEL_TIMEOUT });
  const [first, second] = await silhouetteCanvas(page).evaluateAll((canvases) =>
    canvases.map((canvas) => canvas.getBoundingClientRect().toJSON() as Record<string, number>),
  );
  expect(first.width).toBeGreaterThan(0);
  expect(second).toEqual(first);

  await page.evaluate(() => window.__fakeCamera.setImage("room"));
  await expect(silhouetteCanvas(page)).toHaveCount(0, { timeout: 10_000 });
});

test("draws an overview scene's dialog in the overlay, in front of the players", async ({ page }) => {
  await patchGame(page, "magic-trifle", (game) => {
    const title = game.scenes.find(({ purpose }) => purpose === "game-overview-title")!;
    title.component = { type: "scroll", data: {}, contents: [{ text: "A welcome" }] };
  });
  await page.goto("/game/magic-trifle/play?noCamera=true");
  await expect(page.getByText("A welcome")).toBeVisible();
  await expect(page.locator("#scene-overlay").getByText("A welcome")).toBeVisible();
  const zIndex = (selector: string) => page.locator(selector).evaluate((element) => getComputedStyle(element).zIndex);
  expect(Number(await zIndex("#scene-overlay"))).toBeGreaterThan(Number(await zIndex("#scene-interaction")));
});

test("switches camera from the HUD by saving the choice and reloading the game where it was", async ({ page }) => {
  await openCameraGame(page);
  await clickTitle(page);
  await page.getByRole("button", { name: "Menu" }).click();
  await expect(page.getByRole("combobox", { name: "Selected camera" })).toBeVisible();
  await expect(page.getByRole("option", { name: /\(active\)$/ })).toHaveCount(1);
  page.once("dialog", (dialog) => void dialog.accept());
  const reloaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "Select" }).click();
  await reloaded;
  // A full reload asks the server, which (like GitHub Pages) may add the page's trailing slash
  await expect(page).toHaveURL(/\/play\/?$/);
  await expect(page.getByRole("button", { name: "Menu" })).toBeVisible();
});
