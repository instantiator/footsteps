import { readdirSync, readFileSync } from "node:fs";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";
import { completeChallenge, fire, goToScene, openMenu, submitKeyword } from "./fixtures/hudDriver";

/** Unicornica blackout, played without the camera, with motion reduced so scene changes are immediate. */
const openGame = async (page: Page, query = "") => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/game/unicornica/play?noCamera=true${query}`);
};

/** The caption a scene's placeholder shows. */

/** How many stars have popped, from the sky's style. */
const popped = (page: Page) =>
  page.locator(".ledge-sky").evaluate((sky: HTMLElement) => Number(sky.style.getPropertyValue("--popped")));

/** The island map, the stages' overview. */
const islandMap = (page: Page) => page.locator(".map-island");

/** The phone of the distress call, the first scene. */
const callScreen = (page: Page) => page.locator(".call-screen");

/** Records every sound and video the page plays, and its source, for {@link played} and {@link stillPlaying}. */
const recordPlays = (page: Page) =>
  page.addInitScript(() => {
    const played: string[] = [];
    const media: HTMLMediaElement[] = [];
    Object.assign(window, { played, media });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      played.push(this.src);
      media.push(this);
      return play.call(this);
    };
  });

/** Whether a sound or video whose source matches the pattern is still playing. */
const stillPlaying = (page: Page, pattern: RegExp) =>
  page.evaluate(
    (source) =>
      (window as unknown as { media: HTMLMediaElement[] }).media.some(
        (element) => !element.paused && new RegExp(source).test(element.src),
      ),
    pattern.source,
  );

/** The sources played so far, oldest first, separated by spaces. */
const played = (page: Page) => page.evaluate(() => (window as unknown as { played: string[] }).played.join(" "));

/** How many times a source matching the pattern has played. */
const timesPlayed = async (page: Page, pattern: RegExp) =>
  (await played(page)).split(" ").filter((source) => pattern.test(source)).length;

test("credits the nyan cat in the home page's attributions", async ({ page }) => {
  await page.goto("/#attributions");
  await expect(
    page.getByText(
      "Nyan Cat / Pop Tart Cat character originally created by Christopher Torres (prguitarman) and used as fan-art.",
    ),
  ).toBeVisible();
});

test("closing the game silences its music", async ({ page }) => {
  await recordPlays(page);
  await openGame(page);
  await expect.poll(() => stillPlaying(page, /music-1\.mp3/)).toBe(true);
  page.once("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Close" }).click();
  await expect.poll(() => stillPlaying(page, /\.mp3/)).toBe(false);
});

test("goes from the title straight into the landing stage, not the map", async ({ page }) => {
  await openGame(page);
  await page.locator("#title-start").click();
  await expect(callScreen(page)).toBeVisible();
});

test("lets the operator start the game from the title", async ({ page }) => {
  await openGame(page);
  await fire(page, "Start the game");
  await expect(callScreen(page)).toBeVisible();
});

test("plays through every stage, returning to the map between the island's stages", async ({ page }) => {
  test.slow();
  await recordPlays(page);
  await openGame(page);
  await page.locator("#title-start").click();
  await expect(callScreen(page)).toBeVisible();
  await completeChallenge(page);
  await expect(viewScreen(page)).toBeVisible();
  await completeChallenge(page);
  await expect(page.locator("#wizard")).toHaveCount(1);
  await completeChallenge(page);
  await expect(page.locator("#reindeer-1")).toBeAttached();
  const island = [
    { stage: /Stage 2: Forest/, creature: "#puppy-1", keyword: "BEACH" },
    { stage: /Stage 3: Beach/, creature: "#dungbeetle", keyword: "CAVES" },
    { stage: /Stage 4: Caves/, creature: "#spider-avery", keyword: "MOUNTAIN" },
    { stage: /Stage 5: Mountain/, creature: "#dino-striped", keyword: "WATERFALL" },
  ];
  let keyword = "FOREST";
  for (const { stage, creature, keyword: next } of island) {
    await submitKeyword(page, keyword);
    await expect(islandMap(page)).toBeVisible();
    await goToScene(page, stage);
    await expect(page.locator(creature)).toBeAttached();
    keyword = next;
  }
  await submitKeyword(page, keyword);
  await goToScene(page, /Stage 6: Waterfall/);
  await expect(page.locator("#kitty")).toBeAttached();
  await completeChallenge(page);
  await expect(page.locator("#rainbow-source")).toBeAttached();
  await expect.poll(() => popped(page)).toBe(60);
  await fire(page, "Cast the spell");
  await expect.poll(() => popped(page), { timeout: 20000 }).toBe(0);
  await expect(page.locator(".ledge-sky")).toHaveClass(/ledge-dawn/, { timeout: 10000 });
  const mapMusic = await timesPlayed(page, /elevator-music\.mp3/);
  await completeChallenge(page);
  await expect(page.locator("#thanks")).toHaveText("Thanks for playing!");
  await expect(page.locator(".unicornica-backdrop")).toHaveCSS("background-image", /title/);
  await page.screenshot({ path: test.info().outputPath("thanks.png") });
  await expect.poll(() => timesPlayed(page, /elevator-music\.mp3/), { timeout: 5000 }).toBe(mapMusic + 1);
  // Only the map music: the spell's closing music ends with its scene
  expect(await stillPlaying(page, /music-2\.mp3/)).toBe(false);
});

/** Goes to a scene the game has locked so far, as the operator can. */
const goToLockedScene = async (page: Page, label: RegExp) => {
  await openMenu(page);
  await page.getByRole("checkbox", { name: "Allow locked scenes" }).check();
  await goToScene(page, label);
};

/** The island's painted places, with the scene each is in. */
const PLACES = [
  { place: "forest", scene: /Challenge 2\.1/ },
  { place: "beach", scene: /Challenge 3\.1/ },
  { place: "caves", scene: /Challenge 4\.1/ },
  { place: "mountain", scene: /Challenge 5\.1/ },
  { place: "waterfall", scene: /Challenge 6\.1/ },
];

test("paints each of the island's places behind the floor, filling the screen at 16:9 and 4:3", async ({ page }) => {
  test.slow();
  await openGame(page);
  for (const { place, scene } of PLACES) {
    await goToLockedScene(page, scene);
    await page.keyboard.press("Escape");
    const art = page.locator(".scene-art");
    await expect(art).toHaveCSS("background-image", new RegExp(`${place}\\.webp`));
    const loaded = await art.evaluate(async (element) => {
      const image = new Image();
      image.src = getComputedStyle(element).backgroundImage.slice(5, -2);
      await image.decode();
      return image.naturalWidth;
    });
    expect(loaded).toBe(1920);
    for (const [name, size] of [
      ["16x9", { width: 1280, height: 720 }],
      ["4x3", { width: 960, height: 720 }],
    ] as const) {
      await page.setViewportSize(size);
      const screenBox = await page.locator("#game-viewport").boundingBox();
      await expect.poll(() => art.boundingBox()).toEqual(screenBox);
      await page.screenshot({ path: test.info().outputPath(`${place}-${name}.png`) });
    }
    await page.setViewportSize({ width: 1280, height: 720 });
  }
});

test("draws the rocky ledge under a starry sky, at 16:9 and 4:3", async ({ page }) => {
  await openGame(page);
  await goToScene(page, /Challenge 1\.3: Wizard/);
  await expect(page.locator(".ledge-sky .star")).toHaveCount(60);
  // A popped star has burst: flared wide and faded out
  const firstStar = page.locator('.ledge-sky .star[style*="--n: 0;"]');
  await page.locator(".ledge-sky").evaluate((sky: HTMLElement) => sky.style.setProperty("--popped", "1"));
  await expect(firstStar).toHaveCSS("opacity", "0");
  await expect(firstStar).toHaveCSS("scale", "4");
  await page.locator(".ledge-sky").evaluate((sky: HTMLElement) => sky.style.setProperty("--popped", "0"));
  await expect(firstStar).toHaveCSS("opacity", "1");
  await expect(page.locator(".screen-foreground .ledge-rocks").first()).toBeVisible();
  await expect(page.locator(".ledge-valley")).toHaveCount(0);
  for (const [name, size] of [
    ["ledge-16x9", { width: 1280, height: 720 }],
    ["ledge-4x3", { width: 1024, height: 768 }],
  ] as const) {
    await page.setViewportSize(size);
    await page.waitForTimeout(500);
    await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
  }
});

test("keeps the reindeer-icorns past the screen's edges, at 16:9 and 4:3, until they're brought in", async ({
  page,
}) => {
  for (const size of [
    { width: 1280, height: 720 },
    { width: 1024, height: 768 },
  ]) {
    await page.setViewportSize(size);
    await openGame(page);
    await goToScene(page, /Reindeer-icorns/);
    await page.keyboard.press("Escape");
    await expect(page.locator(".screen-foreground .ledge-rocks")).toHaveCount(2);
    const screen = (await page.locator("#game-viewport").boundingBox())!;
    /** How far each reindeer-icorn's far edge is inside the screen: negative while it is past that edge. */
    const inside = async () => {
      const [left, right] = [
        await page.locator("#reindeer-1").boundingBox(),
        await page.locator("#reindeer-2").boundingBox(),
      ];
      return [left!.x + left!.width - screen.x, screen.x + screen.width - right!.x].map(Math.round);
    };
    await expect.poll(async () => Math.max(...(await inside()))).toBeLessThanOrEqual(0);
    await fire(page, "Bring them in");
    await expect.poll(async () => Math.min(...(await inside())), { timeout: 10000 }).toBeGreaterThan(0);
  }
});

test("rings, answers and ends the distress call from the operator's triggers", async ({ page }) => {
  test.slow();
  await recordPlays(page);
  await openGame(page);
  await page.locator("#title-start").click();
  const phone = page.locator(".phone");
  await expect(phone).toBeHidden();
  await fire(page, "Start call");
  await expect(callScreen(page)).toHaveClass(/call-ringing/);
  await expect(phone).toBeVisible();
  await fire(page, "Call sound");
  expect(await timesPlayed(page, /mumbling-\d\.mp3/)).toBe(0);
  await fire(page, "Answer");
  await expect(callScreen(page)).toHaveClass(/call-answered/);
  await expect(callScreen(page)).not.toHaveClass(/call-ringing/);
  // Answering plays the call at once; Call sound plays it again once it has finished
  await expect.poll(() => played(page)).toMatch(/ringer[^ ]*\.mp3.* .*mumbling-\d\.mp3/);
  expect(await timesPlayed(page, /mumbling-\d\.mp3/)).toBe(1);
  await page.waitForTimeout(7500);
  await fire(page, "Call sound");
  await expect.poll(() => timesPlayed(page, /mumbling-\d\.mp3/)).toBe(2);
  // Answering again, once answered, plays the call again too
  await page.waitForTimeout(7500);
  await fire(page, "Answer");
  await expect.poll(() => timesPlayed(page, /mumbling-\d\.mp3/)).toBe(3);
  await fire(page, "End call");
  await expect(phone).toBeHidden();
});

/** The spaceship's view screen frame, whose class says what it shows. */
const viewScreen = (page: Page) => page.locator(".ship-screen-frame");

/** Jumps a playing video to just before its end. */
const nearEnd = (page: Page, id: string) =>
  page.locator(`#${id}`).evaluate((video: HTMLVideoElement) => {
    video.currentTime = video.duration - 0.3;
  });

test("shows a big view screen of the front door, at 16:9 and 4:3", async ({ page }) => {
  await openGame(page);
  await goToScene(page, /Challenge 1\.2: Launch/);
  await page.keyboard.press("Escape");
  await expect(page.locator(".view-house")).toBeVisible();
  for (const [name, size] of [
    ["ship-16x9", { width: 1280, height: 720 }],
    ["ship-4x3", { width: 1024, height: 768 }],
  ] as const) {
    await page.setViewportSize(size);
    await page.waitForTimeout(500);
    await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
    const screen = (await page.locator("#game-viewport").boundingBox())!;
    const view = (await page.locator(".ship-view").boundingBox())!;
    expect(view.width / screen.width).toBeGreaterThan(0.45);
    expect((view.y - screen.y) / screen.height).toBeLessThan(0.15);
    expect(view.y).toBeGreaterThanOrEqual(screen.y);
  }
});

test("launches the spaceship through static, the three videos with static between them, to the ledge", async ({
  page,
}) => {
  test.slow();
  await openGame(page);
  await goToScene(page, /Challenge 1\.2: Launch/);
  await expect(viewScreen(page)).toHaveClass(/showing-house/);
  await fire(page, "Player at seat 2 (off)");
  await expect(page.locator(".seat-light.green")).toHaveCount(1);
  await fire(page, "Launch");
  await expect(viewScreen(page)).toHaveClass(/showing-static/);
  for (const id of ["launch", "travel", "landing"]) {
    await expect(viewScreen(page)).toHaveClass(new RegExp(`showing-${id}`));
    await expect.poll(() => page.locator(`#${id}`).evaluate((video: HTMLVideoElement) => !video.paused)).toBe(true);
    await nearEnd(page, id);
    await expect(viewScreen(page)).toHaveClass(/showing-static/);
  }
  await expect(viewScreen(page)).toHaveClass(/showing-ledge/, { timeout: 5000 });
});

test("marks the journey's progress from Earth towards Unicornica, to elevator music, and touches down", async ({
  page,
}) => {
  test.slow();
  await recordPlays(page);
  await openGame(page);
  await goToScene(page, /Challenge 1\.2: Launch/);
  await fire(page, "Launch");
  await expect(viewScreen(page)).toHaveClass(/showing-launch/, { timeout: 10000 });
  await nearEnd(page, "launch");
  await expect(viewScreen(page)).toHaveClass(/showing-travel/, { timeout: 10000 });
  const ship = page.locator(".progress-ship");
  await expect(ship).toBeVisible();
  const earth = (await page.locator(".progress-earth").boundingBox())!;
  const start = (await ship.boundingBox())!;
  expect(Math.abs(start.x - (earth.x + earth.width / 2))).toBeLessThan(earth.width);
  await page.waitForTimeout(1600);
  expect((await ship.boundingBox())!.x).toBeGreaterThan(start.x);
  await expect.poll(() => played(page)).toMatch(/elevator-music\.mp3/);
  await nearEnd(page, "travel");
  await expect(ship).toBeHidden();
  await expect(viewScreen(page)).toHaveClass(/showing-landing/, { timeout: 10000 });
  await nearEnd(page, "landing");
  await expect(viewScreen(page)).toHaveClass(/showing-ledge/, { timeout: 5000 });
  await page.screenshot({ path: test.info().outputPath("ship-ledge.png") });
});

test("the journey's ship only moves well inside its blinks off, not at their edges", async ({ page }) => {
  await page.goto("/game/unicornica/play?noCamera=true");
  await goToScene(page, /Challenge 1\.2: Launch/);
  await fire(page, "Launch");
  await expect(viewScreen(page)).toHaveClass(/showing-travel/, { timeout: 30_000 });
  // Each frame of the 40 s journey, at 60 fps: where the ship is, and whether it shows
  const frames = await page.locator(".progress-ship").evaluate((ship) => {
    const animations = ship.getAnimations();
    animations.forEach((animation) => animation.pause());
    return Array.from({ length: 40 * 60 }, (_, frame) => {
      animations.forEach((animation) => (animation.currentTime = (frame * 1000) / 60));
      const style = getComputedStyle(ship);
      return { left: style.left, shown: style.opacity !== "0" };
    });
  });
  const moves = frames.flatMap((frame, index) => (index > 0 && frame.left !== frames[index - 1].left ? [index] : []));
  expect(moves.length).toBe(52);
  // Hidden for 3 frames (50 ms) either side of each move, as the blink and the move run on different threads
  const shownNear = moves.filter((index) => frames.slice(index - 3, index + 3).some((frame) => frame.shown));
  expect(shownNear).toEqual([]);
});

test("dims the room half way through the launch, but not its lights, and lights it again as it lands", async ({
  page,
}) => {
  test.slow();
  await openGame(page);
  await goToScene(page, /Challenge 1\.2: Launch/);
  const room = page.locator(".ship-room");
  await expect(room).not.toHaveClass(/dim/);
  await fire(page, "Launch");
  await expect(viewScreen(page)).toHaveClass(/showing-launch/, { timeout: 10000 });
  await page.locator("#launch").evaluate((video: HTMLVideoElement) => {
    video.currentTime = 7.5;
  });
  await expect(room).toHaveClass(/dim/);
  await expect(page.locator(".ship-floor")).toHaveClass(/dim/);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: test.info().outputPath("ship-dim.png") });
  await nearEnd(page, "launch");
  await expect(viewScreen(page)).toHaveClass(/showing-travel/, { timeout: 10000 });
  await nearEnd(page, "travel");
  await expect(viewScreen(page)).toHaveClass(/showing-landing/, { timeout: 10000 });
  await page.locator("#landing").evaluate((video: HTMLVideoElement) => {
    video.currentTime = 12.5;
  });
  await expect(room).not.toHaveClass(/dim/);
});

test("lights a seat for a player standing behind or in front of its chair", async ({ page }) => {
  await openGame(page);
  await goToScene(page, /Challenge 1\.2: Launch/);
  await page.keyboard.press("Escape");
  const light = page.locator(".seat-light").first();
  for (const y of [0.15, 0.85]) {
    const pad = (await page.locator("#seat-1").boundingBox())!;
    await page.mouse.move(pad.x + pad.width / 2, pad.y + pad.height * y);
    await expect(light).toHaveClass(/green/);
    await page.mouse.move(5, 5);
    await expect(light).not.toHaveClass(/green/);
  }
});

test("resets the launch mid-flight to static, and nothing carries on", async ({ page }) => {
  await openGame(page);
  await goToScene(page, /Challenge 1\.2: Launch/);
  await fire(page, "Launch");
  await expect(viewScreen(page)).toHaveClass(/showing-launch/);
  await fire(page, "Reset to before the launch");
  await expect(viewScreen(page)).toHaveClass(/showing-static/);
  await page.waitForTimeout(2500);
  await expect(viewScreen(page)).toHaveClass(/showing-static/);
  expect(await page.locator("#launch").evaluate((video: HTMLVideoElement) => video.paused)).toBe(true);
  await fire(page, "Restart the launch");
  await expect(viewScreen(page)).toHaveClass(/showing-launch/);
});

test("the wizard is there from the start, unseen and not yet speaking, when the ship lands with the screen fading", async ({
  page,
}) => {
  // The ledge's templates arrive late, as over a slow connection, so they render well after the scene starts
  await page.route("**/unicornica/ledge/ledge.html", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goto("/game/unicornica/play?noCamera=true");
  await page.locator("#title-start").click();
  await expect(callScreen(page)).toBeVisible();
  await completeChallenge(page);
  await expect(viewScreen(page)).toBeVisible();
  await completeChallenge(page);
  const wizard = page.locator("#wizard");
  await expect(wizard).toBeVisible({ timeout: 10000 });
  await expect(wizard).not.toHaveAttribute("data-speaking");
  await expect.poll(() => masked(wizard)).toBe(true);
});

/** Whether the wizard is masked by static, so not fully seen. */
const masked = (wizard: Locator) => wizard.evaluate((figure) => figure.style.maskImage !== "");

/** Starts the wizard for the first time, and waits out his materialising until he speaks. */
const startWizard = async (page: Page) => {
  await fire(page, "Start the wizard");
  await expect(page.locator("#wizard")).toHaveAttribute("data-speaking", "", { timeout: 12000 });
};

test("the wizard materialises out of static to its sound, then speaks; once seen, he speaks at once", async ({
  page,
}) => {
  test.slow();
  await recordPlays(page);
  await openGame(page);
  await goToScene(page, /Challenge 1\.3: Wizard/);
  const wizard = page.locator("#wizard");
  await expect.poll(() => masked(wizard)).toBe(true);
  await expect(wizard).toHaveCSS("opacity", "1");
  await fire(page, "Start the wizard");
  await expect.poll(() => played(page)).toMatch(/materialise\.mp3/);
  // Starting again while he materialises does nothing more
  await fire(page, "Start the wizard");
  await expect(wizard).not.toHaveAttribute("data-speaking");
  expect(await masked(wizard)).toBe(true);
  await page.waitForTimeout(4000);
  await page.screenshot({ path: test.info().outputPath("wizard-materialising.png") });
  await expect(wizard).toHaveAttribute("data-speaking", "", { timeout: 12000 });
  expect(await masked(wizard)).toBe(false);
  expect(await timesPlayed(page, /materialise\.mp3/)).toBe(1);
  // Restarted, he stays seen, and starts speaking at once
  await fire(page, "Restart the wizard");
  await expect(wizard).toHaveCount(1);
  await expect(wizard).not.toHaveAttribute("data-speaking");
  expect(await masked(wizard)).toBe(false);
  await fire(page, "Start the wizard");
  await expect(wizard).toHaveAttribute("data-speaking", "", { timeout: 2000 });
  expect(await timesPlayed(page, /materialise\.mp3/)).toBe(1);
});

test("restarting the wizard before he has materialised keeps him unseen", async ({ page }) => {
  await openGame(page);
  await goToScene(page, /Challenge 1\.3: Wizard/);
  await fire(page, "Restart the wizard");
  const wizard = page.locator("#wizard");
  await expect(wizard).toHaveCount(1);
  await expect.poll(() => masked(wizard)).toBe(true);
});

test("the wizard never shows unmasked before he has first been seen", async ({ page }) => {
  // Records every moment the wizard is drawn without his static, from the page's first frame
  await page.addInitScript(() => {
    const seenBare: number[] = [];
    Object.assign(window, { seenBare });
    const check = () => {
      const wizard = document.querySelector<HTMLElement>("#wizard");
      if (wizard && getComputedStyle(wizard).opacity !== "0" && wizard.style.maskImage === "") {
        seenBare.push(performance.now());
      }
      requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });
  await openGame(page);
  await goToScene(page, /Challenge 1\.3: Wizard/);
  const wizard = page.locator("#wizard");
  await expect.poll(() => masked(wizard)).toBe(true);
  await fire(page, "Restart the wizard");
  await page.waitForTimeout(500);
  await expect.poll(() => masked(wizard)).toBe(true);
  // Nor as his materialising static takes over from the static that kept him unseen
  await fire(page, "Start the wizard");
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => (window as unknown as { seenBare: number[] }).seenBare.length)).toBe(0);
});

/** The wizard's voice, as the page plays it. */
const CRUMBLES = /voices\/crumbles\.mp3/;

/** How far into the wizard's speech its sound is, in seconds. */
const crumblesAt = (page: Page) =>
  page.evaluate(
    (source) =>
      (window as unknown as { media: HTMLMediaElement[] }).media
        .filter((element) => new RegExp(source).test(element.src))
        .at(-1)?.currentTime,
    CRUMBLES.source,
  );

/** How many sounds of the wizard's speech the page has played. */
const crumblesVoices = (page: Page) =>
  page.evaluate(
    (source) =>
      new Set(
        (window as unknown as { media: HTMLMediaElement[] }).media.filter((element) =>
          new RegExp(source).test(element.src),
        ),
      ).size,
    CRUMBLES.source,
  );

/** Jumps the wizard's speech to `seconds` into it, or to just before its end. */
const crumblesSeek = (page: Page, seconds?: number) =>
  page.evaluate(
    ({ source, seconds }) => {
      const voice = (window as unknown as { media: HTMLMediaElement[] }).media
        .filter((element) => new RegExp(source).test(element.src))
        .at(-1)!;
      voice.currentTime = seconds ?? voice.duration - 0.3;
    },
    { source: CRUMBLES.source, seconds },
  );

test("the wizard speaks, spins away, and the stars all pop; restarting brings him and them back", async ({ page }) => {
  test.slow();
  await recordPlays(page);
  await openGame(page);
  await goToScene(page, /Challenge 1\.3: Wizard/);
  const wizard = page.locator("#wizard");
  await expect(wizard).toHaveCount(1);
  await startWizard(page);
  await expect.poll(() => crumblesAt(page)).toBeGreaterThan(0);
  // With motion, so he is seen leaving rather than gone at once
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await crumblesSeek(page);
  // Dun dun dun plays as he leaves, on a jet, not after
  await expect.poll(() => played(page), { timeout: 5000 }).toMatch(/dundundun\.mp3/);
  await expect(page.locator("#wizard-spot")).toHaveAttribute("data-leaving", "");
  expect(await wizard.evaluate((figure) => figure.getAnimations().length)).toBeGreaterThan(0);
  await expect(wizard.locator(".wizard-jet")).toHaveCSS("opacity", "1");
  await page.waitForTimeout(800);
  await page.screenshot({ path: test.info().outputPath("wizard-leaving.png") });
  await expect.poll(() => popped(page), { timeout: 20000 }).toBeGreaterThan(0);
  await expect.poll(() => popped(page), { timeout: 30000 }).toBe(60);
  await fire(page, "Restart the wizard");
  await expect(wizard).toHaveCount(1);
  await expect.poll(() => popped(page)).toBe(0);
  await expect(wizard).not.toHaveAttribute("data-speaking");
});

test("the wizard shuts his mouth and rests in his long pauses, and moves again the moment he speaks", async ({
  page,
}) => {
  test.slow();
  await recordPlays(page);
  await openGame(page);
  await goToScene(page, /Challenge 1\.3: Wizard/);
  const wizard = page.locator("#wizard");
  await startWizard(page);
  await expect.poll(() => crumblesAt(page)).toBeGreaterThan(0);
  await expect(wizard).not.toHaveAttribute("data-quiet");
  // His recording is silent from 58.1 s to 61.3 s
  await crumblesSeek(page, 58);
  await expect(wizard).toHaveAttribute("data-quiet", "", { timeout: 2000 });
  await expect(wizard.locator('[data-role="head-top"]')).toHaveCSS("animation-name", "none");
  await crumblesSeek(page, 61.5);
  await expect(wizard).not.toHaveAttribute("data-quiet", { timeout: 1000 });
  await expect(wizard.locator('[data-role="head-top"]')).toHaveCSS("animation-name", "caricature-flap");
});

test("the wizard hops and leans as he starts speaking, and his head flaps on a chosen side", async ({ page }) => {
  // Every chance comes up, so he hops and leans at once; each flap hinges on the side a roll of 0.1 picks
  await page.addInitScript(() => (Math.random = () => 0.1));
  await openGame(page);
  await goToScene(page, /Challenge 1\.3: Wizard/);
  // The game opens with motion reduced, which keeps him still
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const wizard = page.locator("#wizard");
  await startWizard(page);
  const moved = (property: string) =>
    wizard.evaluate(
      (figure, name) =>
        figure
          .getAnimations()
          .some(
            (animation) =>
              animation.effect instanceof KeyframeEffect &&
              animation.effect.getKeyframes().some((frame) => name in frame),
          ),
      property,
    );
  await expect.poll(() => moved("translate"), { timeout: 1000 }).toBe(true);
  await expect.poll(() => moved("rotate"), { timeout: 1000 }).toBe(true);
  await page.waitForTimeout(400);
  await page.screenshot({ path: test.info().outputPath("wizard-moving.png") });
  await expect
    .poll(() =>
      wizard
        .locator('[data-role="head-top"]')
        .evaluate((part) => part.style.getPropertyValue("--caricature-flap-side")),
    )
    .toBe("1");
});

test("pausing the wizard and starting him again carries on his speech; restarting mid-speech doesn't spin him away", async ({
  page,
}) => {
  test.slow();
  await recordPlays(page);
  await openGame(page);
  await goToScene(page, /Challenge 1\.3: Wizard/);
  const wizard = page.locator("#wizard");
  await startWizard(page);
  await expect.poll(() => crumblesAt(page)).toBeGreaterThan(1);
  await fire(page, "Pause the wizard");
  await expect(wizard).toHaveAttribute("data-speaking", "paused");
  const pausedAt = (await crumblesAt(page))!;
  await fire(page, "Start the wizard");
  await expect(wizard).toHaveAttribute("data-speaking", "");
  await expect.poll(() => crumblesAt(page)).toBeGreaterThan(pausedAt);
  // The same sound carried on: no second one started
  expect(await crumblesVoices(page)).toBe(1);
  await fire(page, "Restart the wizard");
  await expect(wizard).toHaveCount(1);
  await expect(wizard).not.toHaveAttribute("data-speaking");
  await expect.poll(() => stillPlaying(page, CRUMBLES)).toBe(false);
  // The speech the restart cut short ends, but the new wizard stays where he is
  await page.waitForTimeout(1500);
  expect(await wizard.evaluate((figure) => figure.getAnimations().length)).toBe(0);
});

for (const { scene, name } of [
  { scene: /Challenge 1\.3: Wizard/, name: "the wizard's" },
  { scene: /Challenge 1\.4/, name: "the reindeer-icorns'" },
  { scene: /Challenge 6\.2/, name: "the spell's" },
]) {
  test(`gives each player a jetpack that fires near and past the ledge's edge, on ${name} ledge`, async ({ page }) => {
    await openGame(page);
    await goToLockedScene(page, scene);
    await page.keyboard.press("Escape");
    const jetpack = page.locator(".player-attachments .jetpack");
    await expect(page.locator(".ledge-floor")).toBeAttached();
    await expect(async () => {
      await page.mouse.move(640, 650);
      await page.mouse.move(641, 650);
      await expect(jetpack).toHaveCount(1, { timeout: 500 });
    }).toPass();
    await expect(jetpack).not.toHaveAttribute("data-on", /beyond-ledge/);
    // Just on the ledge, short of its edge, it already fires
    const ledge = (await page.locator(".ledge-floor").boundingBox())!;
    await page.mouse.move(640, ledge.y + 10);
    await expect(jetpack).toHaveAttribute("data-on", /beyond-ledge/);
  });
}

/** The scenes with creatures, the ones each should have, and whether they must be brought in first. */
const CREATURES = [
  // Crumbles, until he is filmed: a head and a cloak, his arms under it
  { scene: /Challenge 1\.3: Wizard/, ids: ["wizard"], arrive: false, parts: 3 },
  { scene: /Challenge 1\.4/, ids: ["reindeer-1", "reindeer-2"], arrive: true },
  { scene: /Challenge 2\.1/, ids: ["puppy-1"], arrive: false },
  { scene: /Challenge 3\.1/, ids: ["dungbeetle"], arrive: false },
  {
    scene: /Challenge 4\.1/,
    ids: ["spider-guide", "spider-avery", "spider-eden", "spider-ernie", "spider-twins"],
    arrive: true,
  },
  { scene: /Challenge 5\.1/, ids: ["dino-striped", "dino-cyan", "dino-yellow"], arrive: false },
  { scene: /Challenge 6\.1/, ids: ["kitty"], arrive: false },
];

test("every creature's head flaps on either side", () => {
  const templates = readdirSync("public/games/unicornica", { recursive: true, encoding: "utf8" }).filter((file) =>
    file.endsWith(".html"),
  );
  const figures = templates.flatMap(
    (file) =>
      readFileSync(`public/games/unicornica/${file}`, "utf8").match(/<div[^>]*\bdata-caricature\b[^>]*>/g) ?? [],
  );
  expect(figures.length).toBeGreaterThanOrEqual(20);
  for (const figure of figures) expect(figure).toContain("data-talk-animation-mirror");
});

test("draws every creature from its own parts, all loaded, at rest and speaking", async ({ page }) => {
  test.slow();
  await openGame(page);
  for (const { scene, ids, arrive, parts: least = 5 } of CREATURES) {
    await goToLockedScene(page, scene);
    await expect(page.locator("[data-caricature]")).toHaveCount(ids.length);
    if (arrive) await fire(page, "Bring them in");
    await page.getByRole("button", { name: "Menu", exact: true }).click();
    for (const id of ids) {
      const parts = page.locator(`#${id} > img`);
      await expect
        .poll(() => parts.evaluateAll((images: HTMLImageElement[]) => images.every((image) => image.naturalWidth > 0)))
        .toBe(true);
      expect(await parts.count()).toBeGreaterThanOrEqual(least);
    }
    await page.waitForTimeout(3500);
    await page.screenshot({ path: test.info().outputPath(`creatures-${ids[0]}.png`) });
    for (const id of ids) await page.locator(`#${id}`).screenshot({ path: test.info().outputPath(`rest-${id}.png`) });
    await page.locator(`#${ids[0]}`).evaluate((figure) => figure.setAttribute("data-speaking", ""));
    await page.waitForTimeout(500);
    await page.locator(`#${ids[0]}`).screenshot({ path: test.info().outputPath(`speaking-${ids[0]}.png`) });
  }
  await expect(page.locator("#puppy-2")).toHaveCount(0);
});

test("rains on the kitty-corn's waterfall", async ({ page }) => {
  await openGame(page);
  await goToLockedScene(page, /Challenge 6\.1/);
  await expect(page.locator("#kitty")).toBeVisible();
  await expect(page.locator("canvas.weatherLayer").first()).toBeAttached();
});

test("'Ready for the spell' completes the kitty-corn's challenge, going on to the spell", async ({ page }) => {
  await openGame(page);
  await goToLockedScene(page, /Challenge 6\.1/);
  await expect(page.locator("#kitty")).toBeVisible();
  await fire(page, "Ready for the spell");
  await expect(page.locator("#rainbow-source")).toBeAttached({ timeout: 10_000 });
});

test("snows on the dino-corns' mountain", async ({ page }) => {
  await openGame(page);
  await goToLockedScene(page, /Challenge 5\.1/);
  await expect(page.locator("#dino-striped")).toBeVisible();
  await expect(page.locator("canvas.weatherLayer").first()).toBeAttached();
});

test("each spider boings as it drops in, and none of them lean", async ({ page }) => {
  await recordPlays(page);
  await openGame(page);
  await goToLockedScene(page, /Challenge 4\.1/);
  await fire(page, "Bring them in");
  await expect.poll(() => timesPlayed(page, /caves\/boing\.mp3/), { timeout: 5000 }).toBe(5);
  const leans = await page
    .locator(".critter-spider")
    .evaluateAll((all) => all.map((s) => s.getAttribute("data-lean-factor")));
  expect(leans).toEqual(["0", "0", "0", "0", "0"]);
});

test("drops the spiders wholly on screen, even with large players, at 16:9 and 4:3", async ({ page }) => {
  for (const size of [
    { width: 1280, height: 720 },
    { width: 1024, height: 768 },
  ]) {
    await page.setViewportSize(size);
    await openGame(page, "&playerScale=1.6");
    await goToLockedScene(page, /Challenge 4\.1/);
    await fire(page, "Bring them in");
    const screen = (await page.locator("#game-viewport").boundingBox())!;
    /** How far the spider furthest out of view is past an edge of the screen, in pixels: 0 or less once all are in. */
    const furthestOut = () =>
      page.locator(".critter-spider").evaluateAll(
        (spiders, { x, y, width, height }) =>
          Math.max(
            ...spiders.map((spider) => {
              const box = spider.getBoundingClientRect();
              return Math.max(y - box.top, x - box.left, box.right - x - width, box.bottom - y - height);
            }),
          ),
        screen,
      );
    await expect.poll(furthestOut, { timeout: 10_000 }).toBeLessThanOrEqual(1);
  }
});

test("a creature steps aside, within its range, from feet in front of it, but not from feet behind it", async ({
  page,
}) => {
  await openGame(page);
  await goToLockedScene(page, /Challenge 2\.1/);
  await page.keyboard.press("Escape");
  const [inFront, behind] = [page.locator("#puppy-2"), page.locator("#puppy-3")];
  await expect(inFront).toBeVisible();
  const box = (await behind.boundingBox())!;
  // Walk in from the back of the floor to behind puppy 3's feet, so it is always in front of them
  await page.mouse.move(box.x + box.width / 2, box.y, { steps: 5 });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height - 60, { steps: 10 });
  await page.waitForTimeout(800);
  await expect(behind).toHaveAttribute("data-floor-x", "100");
  const front = (await inFront.boundingBox())!;
  await page.mouse.move(front.x + front.width / 2, 700, { steps: 10 });
  await page.mouse.move(front.x + front.width / 2, front.y + front.height + 40, { steps: 10 });
  const x = () => inFront.evaluate((puppy) => Number(puppy.getAttribute("data-floor-x")));
  await expect.poll(x).not.toBe(50);
  await expect.poll(async () => Math.abs((await x()) - 50)).toBeLessThanOrEqual(30);
  await expect(behind).toHaveAttribute("data-floor-x", "100");
});

test("leaves the still puppies out of the forest's speaking triggers", async ({ page }) => {
  await openGame(page);
  await goToLockedScene(page, /Challenge 2\.1/);
  await expect(page.locator("#puppy-2")).toBeVisible();
  await openMenu(page);
  await page.getByRole("button", { name: /^Manual trigger:/ }).click();
  const triggers = page.getByRole("listbox", { name: "Manual trigger" });
  await expect(triggers.getByRole("option", { name: /puppy 1/ })).toBeVisible();
  await expect(triggers.getByRole("option", { name: /puppy [23]/ })).toHaveCount(0);
});

/** The spell's lines, as the scene's data gives them. */
const SPELL = [
  "Blend the colours of Unicornica",
  "to bring our magic back,",
  "Cure the wizard's headache",
  "With a magical snack!",
  "Wave your hands and give a clap,",
  "Now bring the stars back!",
];

test("shows the spell letter by letter when the operator asks, and hides it on reset", async ({ page }) => {
  test.slow();
  await page.goto("/game/unicornica/play?noCamera=true");
  await goToLockedScene(page, /Challenge 6\.2/);
  await expect(page.locator("#rainbow-source")).toBeAttached();
  const spell = page.locator(".spell");
  await expect(spell).toHaveCount(0);
  await fire(page, "Show the spell");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const lines = spell.locator(".spell-line");
  await expect(lines).toHaveCount(SPELL.length);
  expect(await lines.evaluateAll((all) => all.map((line) => line.textContent?.replaceAll("\u00a0", " ")))).toEqual(
    SPELL,
  );
  for (const [n, line] of SPELL.entries()) await expect(lines.nth(n).locator("span")).toHaveCount(line.length);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: test.info().outputPath("spell-appearing.png") });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: test.info().outputPath("spell-16x9.png") });
  await page.setViewportSize({ width: 960, height: 720 });
  await page.waitForTimeout(500);
  const box = (await lines.first().boundingBox())!;
  const screen = (await page.locator("#game-viewport").boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(screen.x);
  expect(box.x + box.width).toBeLessThanOrEqual(screen.x + screen.width);
  await page.screenshot({ path: test.info().outputPath("spell-4x3.png") });
  // Casting it, the spell dissipates
  await fire(page, "Cast the spell");
  await expect(spell).toHaveClass(/spell-cast/);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: test.info().outputPath("spell-dissipating.png") });
  await expect.poll(() => spell.evaluate((element) => Number(getComputedStyle(element).opacity))).toBe(0);
  await fire(page, "Reset the storm");
  await expect(spell).toHaveCount(0);
});

test("casting rumbles, clears the storm, and celebrates once every star is back, without snow yet", async ({
  page,
}) => {
  test.slow();
  await recordPlays(page);
  await openGame(page);
  await goToLockedScene(page, /Challenge 6\.2/);
  await expect.poll(() => popped(page)).toBe(60);
  await fire(page, "Cast the spell");
  await expect.poll(() => timesPlayed(page, /rumble\.mp3/)).toBe(1);
  await expect(page.locator(".weatherDark")).toHaveCount(0, { timeout: 10000 });
  await expect.poll(() => popped(page), { timeout: 10000 }).toBeLessThan(60);
  expect(await timesPlayed(page, /music-2\.mp3/)).toBe(0);
  await expect(page.locator("canvas.weatherLayer")).toHaveCount(0);
  await expect.poll(() => popped(page), { timeout: 20000 }).toBe(0);
  await expect.poll(() => timesPlayed(page, /music-2\.mp3/)).toBe(1);
  await expect(page.locator("canvas.weatherLayer")).toHaveCount(0);
  await expect(page.locator(".ledge-sky")).toHaveClass(/ledge-dawn/);
});

/** How many of the finale's dancers stand within the game's viewport (those just past it touch its edge). */
const dancersOnScreen = (page: Page) =>
  page.evaluate(() => {
    const screen = document.querySelector("#game-viewport")?.getBoundingClientRect();
    return [...document.querySelectorAll(".dancer")].filter((dancer) => {
      const box = dancer.getBoundingClientRect();
      return screen !== undefined && box.right > screen.left + 1 && box.left < screen.right - 1;
    }).length;
  });

test("the creatures dance in a line while the closing music plays, and leave when it stops", async ({ page }) => {
  test.slow();
  await recordPlays(page);
  await openGame(page);
  await goToLockedScene(page, /Challenge 6\.2/);
  const dancers = page.locator(".dancer");
  await expect(dancers).toHaveCount(6);
  await expect.poll(() => dancersOnScreen(page)).toBe(0);
  // With motion from the start, as a caricature's own hops and leans would start with it
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await fire(page, "Cast the spell");
  await expect.poll(() => popped(page), { timeout: 30000 }).toBe(0);
  await expect.poll(() => dancersOnScreen(page), { timeout: 5000 }).toBe(6);
  for (const dancer of await dancers.all()) await expect(dancer).toHaveAttribute("data-speaking", /.*/);
  // Speaking without a sound, they never fall quiet
  await page.waitForTimeout(1000);
  for (const dancer of await dancers.all()) await expect(dancer).not.toHaveAttribute("data-quiet");
  const rows = await dancers.evaluateAll((all) => all.map((dancer) => dancer.getAttribute("data-floor-y")));
  expect(new Set(rows)).toEqual(new Set(["28"]));
  // They hop from side to side
  const placed = () => dancers.evaluateAll((all) => all.map((dancer) => getComputedStyle(dancer).translate));
  const before = await placed();
  await page.waitForTimeout(500);
  const after = await placed();
  expect(after.filter((place, i) => place !== before[i])).toHaveLength(6);
  await page.waitForTimeout(3000);
  // In step, a few seconds in: each dances only to the shared CSS dance, no hops or leans of its own, at the same point in it
  const steps = await dancers.evaluateAll((all) =>
    all.map((dancer) => {
      const animations = dancer.getAnimations();
      const dance = animations.filter((animation) => animation instanceof CSSAnimation);
      const style = getComputedStyle(dancer);
      return {
        own: animations.length - dance.length,
        times: dance.map((animation) => Number(animation.currentTime)),
        hop: `${style.getPropertyValue("--hop-x")} ${style.getPropertyValue("--hop-y")}`,
      };
    }),
  );
  expect(steps.map(({ own }) => own)).toEqual([0, 0, 0, 0, 0, 0]);
  const times = steps.flatMap(({ times }) => times);
  expect(Math.max(...times) - Math.min(...times)).toBeLessThan(50);
  expect(new Set(steps.map(({ hop }) => hop)).size).toBe(1);
  await page.screenshot({ path: test.info().outputPath("dancers.png") });
  // Stopping the music, as the end of the piece would, sends them away
  await fire(page, "Reset the storm");
  for (const dancer of await dancers.all()) await expect(dancer).not.toHaveAttribute("data-speaking");
  await expect.poll(() => dancersOnScreen(page), { timeout: 5000 }).toBe(0);
});

test("nyan cats cross the sky 25 s into the celebration, swooshing, over the dancers, and go on reset", async ({
  page,
}) => {
  test.slow();
  await recordPlays(page);
  await page.clock.install();
  await openGame(page);
  await goToLockedScene(page, /Challenge 6\.2/);
  await fire(page, "Cast the spell");
  // The celebration starts as the last star comes back
  while ((await popped(page)) > 0) await page.clock.runFor(250);
  await page.clock.runFor(24_000);
  await expect(page.locator(".nyan")).toHaveCount(0);
  expect(await timesPlayed(page, /swoosh\.mp3/)).toBe(0);
  await page.clock.runFor(2_000);
  const cats = page.locator(".nyan");
  await expect(cats).toHaveCount(10);
  // It snows 5 s after the first sets off
  await expect(page.locator("canvas.weatherLayer")).toHaveCount(0);
  await expect.poll(() => timesPlayed(page, /swoosh\.mp3/)).toBe(1);
  // The dancers dance on beneath them
  expect(await dancersOnScreen(page)).toBe(6);
  // The first sets off at once, left to right, across the sky
  const x = () =>
    cats
      .first()
      .locator("img")
      .evaluate((cat) => cat.getBoundingClientRect().left);
  const start = await x();
  await expect.poll(x).toBeGreaterThan(start + 50);
  await page.clock.runFor(10_000);
  await expect.poll(() => timesPlayed(page, /swoosh\.mp3/)).toBe(5);
  await expect(page.locator("canvas.weatherLayer").first()).toBeAttached();
  // Five more follow, the last 21 s after the first
  await page.clock.runFor(12_000);
  await expect.poll(() => timesPlayed(page, /swoosh\.mp3/)).toBe(10);
  await page.screenshot({ path: test.info().outputPath("nyan-cats.png") });
  // Each ends its crossing with its whole rainbow past the screen's right edge
  const pastTheEdge = await page.evaluate(() => {
    const right = document.querySelector("#game-viewport")!.getBoundingClientRect().right;
    const flights = [...document.querySelectorAll(".nyan")].flatMap((cat) => cat.getAnimations());
    flights.forEach((flight) => flight.finish());
    return [...document.querySelectorAll(".nyan-rainbow")].map(
      (rainbow) => rainbow.getBoundingClientRect().left >= right,
    );
  });
  expect(pastTheEdge).toEqual(Array(10).fill(true));
  await fire(page, "Reset the storm");
  await expect(cats).toHaveCount(0);
});

test("each creature speaks its own voice, pauses and resumes on the operator's triggers", async ({ page }) => {
  test.slow();
  await recordPlays(page);
  await openGame(page);
  await page.locator("#title-start").click();
  for (let landing = 0; landing < 3; landing++) await completeChallenge(page);
  for (const { creature, speak, voice, arrive, keyword, stage } of [
    // Reindeer 2 and the yellow dino have no recording yet, so they mumble
    {
      creature: "reindeer-2",
      speak: "Speak: reindeer 2",
      voice: "shared/mumbling-2",
      arrive: true,
      keyword: "FOREST",
      stage: /Stage 2/,
    },
    {
      creature: "puppy-1",
      speak: "Speak: puppy 1",
      voice: "voices/puppy-1",
      arrive: false,
      keyword: "BEACH",
      stage: /Stage 3/,
    },
    {
      creature: "dungbeetle",
      speak: "Speak",
      voice: "voices/dungbeetle",
      arrive: false,
      keyword: "CAVES",
      stage: /Stage 4/,
    },
    {
      creature: "spider-guide",
      speak: "Speak: the guide",
      voice: "voices/spider-guide",
      arrive: true,
      keyword: "MOUNTAIN",
      stage: /Stage 5/,
    },
    {
      creature: "dino-yellow",
      speak: "Speak: yellow dino",
      voice: "shared/mumbling-1",
      arrive: false,
      keyword: "WATERFALL",
      stage: /Stage 6/,
    },
    { creature: "kitty", speak: "Speak: to the well!", voice: "voices/kitty-well", arrive: false },
    { creature: "kitty", speak: "Speak: dominoes", voice: "voices/kitty-dominoes", arrive: false },
  ]) {
    const figure = page.locator(`#${creature}`);
    await expect(figure).toBeAttached();
    if (arrive) await fire(page, "Bring them in");
    await fire(page, speak);
    await expect(figure).toHaveAttribute("data-speaking", /.*/);
    await expect.poll(async () => (await played(page)).split(" ").at(-1)).toContain(`/unicornica/${voice}.mp3`);
    // Every creature has two arms that jerk as it speaks: a spider's are its lowest legs
    const arms = figure.locator('[data-role="arm"]');
    await expect(arms).toHaveCount(2);
    for (const arm of await arms.all()) await expect(arm).toHaveCSS("animation-name", "caricature-jerk");
    await fire(page, "Pause speaking");
    await expect(figure).toHaveAttribute("data-speaking", "paused");
    await fire(page, "Resume speaking");
    await expect(figure).not.toHaveAttribute("data-speaking", "paused");
    if (!keyword || !stage) break;
    await submitKeyword(page, keyword);
    await expect(islandMap(page)).toBeVisible();
    await goToScene(page, stage);
  }
});

test("the map lights up where to go next only when stood on, names it, coins the finished, and goes there", async ({
  page,
}) => {
  await recordPlays(page);
  await openGame(page);
  await page.locator("#title-start").click();
  for (let landing = 0; landing < 3; landing++) await completeChallenge(page);
  await submitKeyword(page, "FOREST");
  await expect(islandMap(page)).toBeVisible();
  // The music comes in once the stage's completion sounds have had their moment
  expect(await timesPlayed(page, /elevator-music\.mp3/)).toBe(0);
  await expect.poll(() => timesPlayed(page, /elevator-music\.mp3/), { timeout: 5000 }).toBe(1);
  await page.keyboard.press("Escape");
  await expect(page.locator(".map-next")).toHaveAttribute("id", "area-forest");
  await expect(page.locator("#area-landing")).toHaveClass(/map-done/);
  await expect(page.locator("#area-beach")).toHaveClass(/map-locked/);
  await expect(page.locator(".map-coin")).toHaveCount(1);
  const outline = (selector: string) =>
    page.locator(selector).evaluate((area) => getComputedStyle(area).borderTopColor);
  const background = (selector: string) =>
    page.locator(selector).evaluate((area) => getComputedStyle(area).backgroundColor);
  expect(await outline("#area-forest")).toBe("rgba(0, 0, 0, 0)");
  expect(await background("#area-beach")).toBe("rgba(0, 0, 0, 0)");
  const box = (await page.locator("#area-forest").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.locator(".map-name")).toHaveText("Forest");
  await expect(page.locator("#area-forest")).toHaveClass(/map-here/);
  await expect.poll(() => outline("#area-forest")).toBe("rgb(255, 246, 192)");
  await page.screenshot({ path: test.info().outputPath("map.png") });
  await fire(page, "Go to FOREST");
  await page.waitForTimeout(2000);
  await expect(islandMap(page)).toBeVisible(); // the players dissolve into static first
  await expect(page.locator("#puppy-1")).toBeAttached({ timeout: 10000 });
});

/** Moves the sound playing from a source matching the pattern to just before its end, so it ends soon. */
const skipToEnd = (page: Page, pattern: RegExp) =>
  expect
    .poll(() =>
      page.evaluate((source) => {
        const playing = (window as unknown as { media: HTMLMediaElement[] }).media.filter(
          (element) => !element.paused && Number.isFinite(element.duration) && new RegExp(source).test(element.src),
        );
        playing.forEach((element) => (element.currentTime = element.duration - 0.3));
        return playing.length;
      }, pattern.source),
    )
    .toBe(1);

test("shows the kitty-corn's clues once said, and the operator's notes; the HUD shows a clue again", async ({
  page,
}) => {
  await recordPlays(page);
  await openGame(page);
  await goToLockedScene(page, /Challenge 6\.1/);
  await expect(page.locator("#kitty")).toBeVisible();
  await openMenu(page);
  await expect(page.getByRole("group", { name: "Operator notes" })).toContainText("Challenge 6.1: Kitty-corn");
  await expect(page.getByLabel("Notes", { exact: true })).toContainText(
    "complete the scene when it's time for the magic spell",
  );

  const scroll = page.locator(".clueScroll");
  await fire(page, "Speak: to the well!");
  await expect.poll(() => stillPlaying(page, /kitty-well/)).toBe(true);
  await expect(scroll).not.toBeAttached();
  await skipToEnd(page, /kitty-well/);
  await expect(page.getByRole("status", { name: /do not enter/ })).toBeAttached();

  // The next speech hides the clue; cut short by the well again, it shows no clue of its own
  await fire(page, "Speak: dominoes");
  await expect(scroll).not.toBeAttached();
  await expect.poll(() => stillPlaying(page, /kitty-dominoes/)).toBe(true);
  await fire(page, "Speak: to the well!");
  await skipToEnd(page, /kitty-well/);
  await expect(page.getByRole("status", { name: /do not enter/ })).toBeAttached();
  const clues = page.getByRole("combobox", { name: "Clue scrolls" });
  await expect(clues.locator("option:not([disabled])")).toHaveText(["Kittycorn 1"]);

  await page.getByRole("button", { name: "Dismiss clue" }).click();
  await expect(scroll).not.toBeAttached();
  await clues.selectOption("Kittycorn 1");
  await page.getByRole("button", { name: "Show clue" }).click();
  await expect(scroll).toBeAttached();

  await goToLockedScene(page, /Challenge 5\.1/);
  await expect(page.locator("#dino-striped")).toBeVisible();
  await expect(scroll).not.toBeAttached();
});

test("every place on the map, and its coin, is on the floor, so players can stand on it", () => {
  const game = JSON.parse(readFileSync("public/games/unicornica.json", "utf8"));
  const map = game.scenes.find((scene: { purpose: string }) => scene.purpose === "game-overview-stages");
  const { areas, coins } = map.component.data as {
    areas: Record<string, string>;
    coins: Record<string, { x: number; y: number }>;
  };
  const onFloor = (value: number) => value >= 0 && value <= 100;
  for (const area of Object.values(areas)) expect(area.split(" ").map(Number).every(onFloor)).toBe(true);
  for (const { x, y } of Object.values(coins)) expect(onFloor(x) && onFloor(y)).toBe(true);
});
