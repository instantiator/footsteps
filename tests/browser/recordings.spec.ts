import { readFile } from "node:fs/promises";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";
import { MODEL_TIMEOUT, openCameraGame } from "./fixtures/cameraGame";
import { TIME_CODE } from "./fixtures/fakeCamera";
import { peoplePhotoUrls } from "./fixtures/people/people";
import { playVideoFrames, readRecording } from "./recordings";

/** How long the test records for, in milliseconds. */
const RECORD_MS = 3000;

/** How long the fake camera shows each frame, in milliseconds. */
const FRAME_MS = 1000 / 30;

/**
 * Records for at least a time, and until the camera has drawn some frames: a machine without a GPU draws few a second,
 * and a recording of one or two frames checks little.
 */
const recordFor = async (page: Page, ms: number, frames: number) => {
  const draws = () => page.evaluate(() => window.__cameraDraws);
  const start = await draws();
  await page.waitForTimeout(ms);
  await expect.poll(draws, { timeout: MODEL_TIMEOUT }).toBeGreaterThanOrEqual(start + frames);
};

/** The time a frame's time code says it was painted, in milliseconds, wrapped as the code wraps. */
const paintedAt = (red: number[], width: number): number => {
  const { bits, stepMs, height } = TIME_CODE;
  const row = Math.floor(height / 2) * width;
  const code = Array.from({ length: bits }, (_, bit) => red[row + Math.floor(((bit + 0.5) * width) / bits)] > 128);
  return code.reduce((value, on) => value * 2 + (on ? 1 : 0), 0) * stepMs;
};

declare global {
  interface Window {
    /** Each frame given to the model: when, and its time code's top strip, as {@link watchModelInput} reads it. */
    __modelInputs: { at: number; width: number; red: number[] }[];
  }
}

/**
 * Reads the time code of every frame the page gives the model, by wrapping `createImageBitmap`, which the tracking
 * loop calls with the video as it takes each frame.
 */
const watchModelInput = (page: Page) =>
  page.addInitScript((rows) => {
    const original = window.createImageBitmap.bind(window);
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    window.__modelInputs = [];
    window.createImageBitmap = ((source: ImageBitmapSource, ...rest: [ImageBitmapOptions?]) => {
      if (source instanceof HTMLVideoElement) {
        [canvas.width, canvas.height] = [source.videoWidth, rows];
        context.drawImage(source, 0, 0);
        const { data } = context.getImageData(0, 0, canvas.width, rows);
        const red = [...data].filter((_, i) => i % 4 === 0);
        window.__modelInputs.push({ at: performance.now(), width: canvas.width, red });
      }
      return original(source, ...rest);
    }) as typeof window.createImageBitmap;
  }, TIME_CODE.height);

/** Opens the replay page with a recording. */
const openReplay = async (page: Page, zip: string) => {
  await page.goto("/replay");
  await page.getByLabel("Recording:").setInputFiles(zip);
};

/** The item whose key is nearest to the value. */
const nearest = <T>(items: T[], key: (item: T) => number, value: number): T =>
  items.reduce((a, b) => (Math.abs(key(b) - value) < Math.abs(key(a) - value) ? b : a));

test("records the camera with each frame's masks and players, timed to the video", async ({ page }, testInfo) => {
  test.setTimeout(MODEL_TIMEOUT + 60_000);
  await watchModelInput(page);
  await openCameraGame(page, {
    query: "?debug=true&recordingCountdownSeconds=1",
    photos: peoplePhotoUrls(),
    timeCode: true,
  });
  await page.evaluate(() => window.__fakeCamera.setImage("photo:jumping-side-on"));
  await expect.poll(() => page.evaluate(() => window.__cameraDraws), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(2);

  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Record" }).click();
  await expect(page.locator("output.recording-countdown")).toHaveText("1"); // counts down before it records
  await expect(page.getByText(/● Recording \d/)).toBeVisible();
  // Ten frames given to the model, however long they take without a GPU
  const inputs = () => page.evaluate(() => window.__modelInputs.length);
  const start = await inputs();
  await page.waitForTimeout(RECORD_MS);
  await expect.poll(inputs, { timeout: MODEL_TIMEOUT }).toBeGreaterThanOrEqual(start + 10);
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).click();
  const unzipped = readRecording(new Uint8Array(await readFile(await (await download).path())));
  await expect(page.getByRole("button", { name: "Download" })).toHaveCount(0);

  // Every frame has a mask for each person found, the size of the frame, and the tracked player
  const { recording, files } = unzipped;
  expect(recording.frames.length).toBeGreaterThan(5);
  expect(recording.camera).toMatchObject({ label: expect.any(String), width: 640, height: 480 });
  const found = recording.frames.filter(({ detected }) => detected.length > 0);
  expect(found.length).toBeGreaterThan(recording.frames.length / 2);
  for (const { detected, width, height } of found)
    for (const { mask } of detected) expect(files[mask]).toHaveLength(width * height);
  expect(found.some(({ players }) => players.length > 0)).toBe(true);
  // Each tracked player has a game state, and the recording says which scenes it was made in
  expect(found.some(({ players, states }) => players.some(({ id }) => states[id] === "active"))).toBe(true);
  expect(recording.scenes[0]).toMatchObject({ fromMs: 0, game: expect.any(String), scenes: expect.any(String) });

  // The video frame at each recorded frame's time shows the picture the model was given
  const videoFrames = await playVideoFrames(page, unzipped, TIME_CODE.height);
  const modelInputs = await page.evaluate(() => window.__modelInputs);
  const errors = recording.frames.map(({ videoMs, timestamp }) => {
    const shown = nearest(videoFrames, ({ mediaMs }) => mediaMs, videoMs);
    const given = nearest(modelInputs, ({ at }) => at, timestamp);
    return paintedAt(shown.red, shown.width) - paintedAt(given.red, given.width);
  });
  testInfo.annotations.push({
    type: "timing",
    description: `${errors.length} frames, errors ${errors.join(" ")} ms`,
  });
  // Typically to within a frame: a late start event put them all 1–5 frames out. CI's runner, without a GPU, puts them
  // as far out under load (the drift in docs/outstanding-issues.md), so only a machine that can tell them apart checks
  // that. Never a picture taken before it started, which was seconds out.
  const sizes = errors.map(Math.abs).sort((a, b) => a - b);
  if (!process.env.CI) expect(sizes[Math.floor(sizes.length / 2)]).toBeLessThanOrEqual(FRAME_MS);
  expect(sizes.at(-1)).toBeLessThan(250);
});

test("records the game's screen beside the camera with recordingScreen on, and replays both", async ({ page }) => {
  test.setTimeout(MODEL_TIMEOUT + 30_000);
  await openCameraGame(page, {
    query: "?debug=true&recordingScreen=true&recordingCountdownSeconds=0",
    photos: peoplePhotoUrls(),
  });
  await expect.poll(() => page.evaluate(() => window.__cameraDraws), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(2);

  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Record" }).click();
  await expect(page.getByText(/● Recording \d/)).toBeVisible();
  await recordFor(page, 1500, 6);
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).click();
  const zip = await (await download).path();
  const { recording, files } = readRecording(new Uint8Array(await readFile(zip)));

  expect(recording.screen).toBe("screen.webm");
  expect(files["screen.webm"].length).toBeGreaterThan(1000);

  // The replay page plays it back: both videos, and what the game saw in each frame
  await openReplay(page, zip);
  await expect(page.locator("video")).toHaveCount(2);
  // Once it has found its length and gone back to the start, a step goes to the first frame after 0 s
  const camera = page.locator("video").first();
  await expect
    .poll(() => camera.evaluate((video: HTMLVideoElement) => [isFinite(video.duration), video.currentTime]))
    .toEqual([true, 0]);
  const first = recording.frames[0].videoMs > 0 ? 1 : 2;
  await page.getByRole("button", { name: "Next frame" }).click();
  const total = recording.frames.length;
  await expect(page.locator("#replay-frame")).toContainText(`Frame ${first} of ${total}`);
  await expect(page.locator("#replay-frame-count")).toHaveText(`Frame ${first} / ${total}`);
  await expect(page.locator("figcaption").first()).toHaveText(`Camera view, frame ${first} / ${total}`);
  await expect(page.locator("figcaption").last()).toHaveText(`Scene view, frame ${first} / ${total}`);
  await page.getByRole("button", { name: "Next frame" }).click();
  await expect(page.locator("#replay-frame-count")).toHaveText(`Frame ${first + 1} / ${total}`);

  // A bar for each player the recording saw, and the marker dragged to the end and dropped moves the video there
  const seen = new Set(recording.frames.flatMap(({ players }) => players.map(({ id }) => id)));
  await expect(page.locator(".replay-bar")).toHaveCount(seen.size);
  const track = (await page.locator("#replay-marker").locator("..").boundingBox())!;
  const marker = (await page.locator("#replay-marker").boundingBox())!;
  const before = await page.locator("#replay-frame-count").textContent();
  await page.mouse.move(marker.x + 1, track.y + track.height / 2);
  await page.mouse.down();
  await page.mouse.move(track.x + track.width * 0.6, track.y + track.height / 2, { steps: 5 });
  await expect(page.locator("#replay-frame-count")).toHaveText(before!); // not until it's dropped
  await page.mouse.move(track.x + track.width - 1, track.y + track.height / 2, { steps: 5 });
  await page.mouse.up();
  // The video moves to its end, and the replay shows the recorded frame there. That's the last frame, unless a loaded
  // machine's encoders fell behind and the video ends before it (see docs/outstanding-issues.md)
  const timeAndLength = () => camera.evaluate((video: HTMLVideoElement) => [video.currentTime, video.duration]);
  await expect
    .poll(async () => {
      const [at, length] = await timeAndLength();
      return length - at;
    })
    .toBeLessThan(0.1);
  const endMs = (await timeAndLength())[1] * 1000;
  const atEnd = recording.frames.filter(({ videoMs }) => videoMs <= endMs).length;
  // The picture the video ends on can come a little before its length, so the frame before also counts
  await expect(page.locator("#replay-frame-count")).toHaveText(
    new RegExp(`^Frame (${atEnd}|${atEnd - 1}) / ${total}$`),
  );
});

test("keeps each picture the model was given with recordingModelFrames on, and the replay shows it", async ({
  page,
}) => {
  test.setTimeout(MODEL_TIMEOUT + 30_000);
  await openCameraGame(page, {
    query: "?debug=true&recordingModelFrames=true&recordingCountdownSeconds=0",
    photos: peoplePhotoUrls(),
  });
  await expect.poll(() => page.evaluate(() => window.__cameraDraws), { timeout: MODEL_TIMEOUT }).toBeGreaterThan(2);

  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.getByRole("button", { name: "Record" }).click();
  await expect(page.getByText(/● Recording \d/)).toBeVisible();
  await recordFor(page, 1500, 6);
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).click();
  const zip = await (await download).path();
  const { recording, files } = readRecording(new Uint8Array(await readFile(zip)));

  // All but the frames already with the model when Record was pressed, which the pipelined loop can still finish
  const kept = recording.frames.flatMap(({ input }) => (input ? [input] : []));
  expect(kept.length).toBeGreaterThan(0);
  expect(kept.length).toBeGreaterThanOrEqual(recording.frames.length - 2);
  for (const input of kept) {
    expect(input).toMatch(/^inputs\/\d{6}\.jpg$/);
    expect([...files[input].slice(0, 2)]).toEqual([0xff, 0xd8]); // a JPEG
  }

  await openReplay(page, zip);
  // Past the frames without one
  for (let step = 0; step < 3; step++) await page.getByRole("button", { name: "Next frame" }).click();
  await expect(page.locator("#replay-input")).toBeVisible();
});
