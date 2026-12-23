import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures/test";
import { unzipSync } from "fflate";
import { prepareZXingModule as prepareReader, readBarcodes } from "zxing-wasm/reader";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";
import type { GameQrData } from "../../src/entities/data/scenes/GameQrData";
import { openCameraGame, seedCalibration } from "./fixtures/cameraGame";
import { installFakeCamera } from "./fixtures/fakeCamera";

/** A wasm file's bytes, to give zxing in place of fetching it. */
const wasmBinary = (path: string) => {
  const bytes = readFileSync(path);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
};
prepareZXingModule({ overrides: { wasmBinary: wasmBinary("node_modules/zxing-wasm/dist/writer/zxing_writer.wasm") } });
prepareReader({ overrides: { wasmBinary: wasmBinary("node_modules/zxing-wasm/dist/reader/zxing_reader.wasm") } });

/** A QR (or Aztec) code for the text, as a PNG data URL, each module `scale` pixels with a quiet zone round it. */
const qrPng = async (text: string, scale = 8, format: "QRCode" | "Aztec" = "QRCode"): Promise<string> => {
  const { image, error } = await writeBarcode(text, { format, scale });
  if (!image) throw new Error(`could not make a QR code: ${error}`);
  return `data:image/png;base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}`;
};

/** Where the codes the camera reads are shown on the title screen. */
const CSV = "#qr-csv";

/** The title screen's template: the codes read, listed. */
const LISTING = `<p id="qr-count">{{game.qr.count}}</p><p id="qr-csv">{{game.qr.csv}}</p>`;

/** The QR readers the game can use; `native` is the browser's own where it has one. */
const READERS = ["zxing", "native"] as const;

/** What a reading game's title screen shows and reads with. */
interface ReadingGame {
  /** Photos for the fake camera. */
  photos?: Record<string, string>;
  /** The title screen's QR settings, beyond `enabled`. */
  qr?: GameQrData;
  /** The title screen's template. */
  content?: string;
  /** The reader to use. */
  reader?: (typeof READERS)[number];
}

/** Opens the game with its title screen reading QR codes with these settings, and showing this template. */
const openReadingGame = (page: Page, { photos = {}, qr = {}, content = LISTING, reader = "zxing" }: ReadingGame = {}) =>
  openCameraGame(page, {
    photos,
    query: `?qrReader=${reader}`,
    change: (game) => {
      const title = game.scenes.find(({ purpose }) => purpose === "game-overview-title");
      if (!title) throw new Error("the game has no title screen");
      title.qr = { enabled: true, ...qr };
      title.component = {
        type: "template",
        data: {},
        interactionTemplate: {
          sourceType: "embedded",
          content,
        },
      };
    },
  });

/**
 * Draws codes over every frame of the fake camera, each centred at a fraction of the frame, turned and scaled.
 * @param codes each code's image, where its centre goes (fractions), how far it is turned (degrees), and its size (px)
 */
const showCodes = (page: Page, codes: { src: string; x: number; y: number; turn: number; size: number }[]) =>
  page.evaluate(async (list) => {
    const images = await Promise.all(
      list.map(
        (code) =>
          new Promise<{ image: HTMLImageElement } & typeof code>((resolve) => {
            const image = new Image();
            image.onload = () => resolve({ ...code, image });
            image.src = code.src;
          }),
      ),
    );
    window.__fakeCamera.overlay = (context, width) => {
      const height = (width * 3) / 4;
      for (const { image, x, y, turn, size } of images) {
        context.save();
        context.translate(x * width, y * height);
        context.rotate((turn * Math.PI) / 180);
        context.drawImage(image, -size / 2, -size / 2, size, size);
        context.restore();
      }
    };
  }, codes);

for (const reader of READERS) {
  test(`${reader}: reads a code the camera sees into game.qr, with the reader served by the game`, async ({ page }) => {
    const fetched: string[] = [];
    await page.route(/jsdelivr|unpkg/, (route) => (fetched.push(route.request().url()), route.abort()));
    await openReadingGame(page, { photos: { door: await qrPng("door") }, reader });
    await page.evaluate(() => window.__fakeCamera.setImage("photo:door"));
    await expect(page.locator(CSV)).toHaveText("door", { timeout: 30_000 });
    await expect(page.locator("#qr-count")).toHaveText("1");
    expect(fetched).toEqual([]);
  });

  test(`${reader}: reads several codes at once, turned, in the order they appeared`, async ({ page }) => {
    await openReadingGame(page, { reader });
    const [first, second] = [await qrPng("first, with a comma", 6), await qrPng("second", 6)];
    await showCodes(page, [{ src: first, x: 0.3, y: 0.5, turn: 30, size: 200 }]);
    await expect(page.locator(CSV)).toHaveText('"first, with a comma"', { timeout: 30_000 });
    await showCodes(page, [
      { src: first, x: 0.3, y: 0.5, turn: 30, size: 200 },
      { src: second, x: 0.75, y: 0.5, turn: -60, size: 180 },
    ]);
    await expect(page.locator(CSV)).toHaveText('"first, with a comma",second');
  });

  test(`${reader}: reads an Aztec code`, async ({ page }) => {
    await openReadingGame(page, { photos: { lamp: await qrPng("lamp", 8, "Aztec") }, reader });
    await page.evaluate(() => window.__fakeCamera.setImage("photo:lamp"));
    await expect(page.locator(CSV)).toHaveText("lamp", { timeout: 30_000 });
  });

  test(`${reader}: uses the reader asked for`, async ({ page }) => {
    await openReadingGame(page, { photos: { door: await qrPng("door") }, reader });
    await page.evaluate(() => window.__fakeCamera.setImage("photo:door"));
    const native = reader === "native" && (await page.evaluate(() => "BarcodeDetector" in window));
    await expect(page.locator("video[data-qr-reader]")).toHaveAttribute("data-qr-reader", native ? "native" : "zxing", {
      timeout: 30_000,
    });
  });
}

test("both readers give a turned code's corners in the code's own order", async ({ page }) => {
  const corners = `<p id="corners">{{#each game.qr.corners}}{{#each this}}{{x}},{{y}};{{/each}}{{/each}}</p>`;
  const code = await qrPng("turned", 6);
  const read = async (reader: (typeof READERS)[number]) => {
    await openReadingGame(page, { content: LISTING + corners, reader });
    await showCodes(page, [{ src: code, x: 0.5, y: 0.5, turn: 100, size: 260 }]);
    await expect(page.locator(CSV)).toHaveText("turned", { timeout: 30_000 });
    // The smoothed corners settle: two readings, a few frames apart, match
    const shown = page.locator("#corners");
    let before = await shown.textContent();
    await expect
      .poll(
        async () => {
          const now = await shown.textContent();
          const settled = now === before;
          before = now;
          return settled;
        },
        { intervals: [500], timeout: 30_000 },
      )
      .toBe(true);
    const text = before ?? "";
    return text
      .split(";")
      .filter(Boolean)
      .map((pair) => pair.split(",").map(Number));
  };
  const zxing = await read("zxing");
  const native = await read("native");
  test.skip(!(await page.evaluate(() => "BarcodeDetector" in window)), "this browser has no BarcodeDetector");
  expect(zxing).toHaveLength(4);
  expect(native).toHaveLength(4);
  for (const [index, [x, y]] of native.entries()) {
    expect(Math.hypot(x - zxing[index][0], y - zxing[index][1])).toBeLessThan(3);
  }
});

test("forgets a code once it has been gone longer than the hold", async ({ page }) => {
  await openReadingGame(page, { photos: { door: await qrPng("door") } });
  await page.evaluate(() => window.__fakeCamera.setImage("photo:door"));
  await expect(page.locator(CSV)).toHaveText("door", { timeout: 30_000 });
  await page.evaluate(() => window.__fakeCamera.setImage("room"));
  await expect(page.locator("#qr-count")).toHaveText("0");
});

test("outlines codes, and puts an element on one, hidden while there is none", async ({ page }) => {
  const card = `<div id="card" data-qr-position="any" data-qr-orientation-fix="true" style="width:50px;height:50px">hi</div>`;
  await openReadingGame(page, {
    photos: { door: await qrPng("door") },
    qr: { outlineStyle: { stroke: "red" } },
    content: LISTING + card,
  });
  await expect(page.locator("#card")).toBeHidden();
  await page.evaluate(() => window.__fakeCamera.setImage("photo:door"));
  await expect(page.locator('polygon.qr-outline[data-qr-text="door"]')).toHaveCSS("stroke", "rgb(255, 0, 0)", {
    timeout: 30_000,
  });
  await expect(page.locator("#card")).toHaveAttribute("data-qr-visible", "");
  await expect(page.locator("#card")).toBeVisible();
  expect(await page.locator("#card").evaluate((element) => element.style.transform)).toMatch(/^matrix3d\(/);
  const [placed, outline] = [await page.locator("#card").boundingBox(), await page.locator("polygon").boundingBox()];
  expect(placed && outline && Math.abs(placed.x - outline.x) + Math.abs(placed.width - outline.width)).toBeLessThan(8);

  // A dialog takes the players' focus: the outlines hide while it shows, and scanning carries on beneath
  await page.evaluate(() => {
    const dialog = Object.assign(document.createElement("div"), {
      id: "stand-in-dialog",
      className: "dialogContainer",
    });
    document.querySelector("#scene-overlay")!.append(dialog);
  });
  await expect(page.locator(".qrLayer")).toBeHidden();
  await expect(page.locator('polygon.qr-outline[data-qr-text="door"]')).toBeAttached();
  await page.evaluate(() => document.querySelector("#stand-in-dialog")!.remove());
  await expect(page.locator(".qrLayer")).toBeVisible();

  await page.evaluate(() => window.__fakeCamera.setImage("room"));
  await expect(page.locator("#card")).toBeHidden();
  await expect(page.locator("polygon.qr-outline")).toHaveCount(0);
});

test("plays the rules demo's QR stage: codes are listed, fire rules, and the right one answers the riddle", async ({
  page,
}) => {
  const sheet = `data:image/svg+xml;base64,${readFileSync("public/games/rules-demo/qr/codes.svg").toString("base64")}`;
  await page.context().grantPermissions(["camera"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await installFakeCamera(page, { hello: await qrPng("hello"), sheet }, { width: 1280, height: 720 });
  await seedCalibration(page);
  await page.goto("/game/rules-demo/play");
  await page.locator("#demo-title").click();
  await page.locator("#stage-link-qr").click();
  await page.evaluate(() => window.__fakeCamera.setImage("photo:hello"));
  await expect(page.locator("#qr-last")).toHaveText("hello", { timeout: 30_000 });
  await expect(page.locator("#qr-card")).toBeVisible();
  await expect(page.locator('polygon.qr-outline[data-qr-text="hello"]')).toBeAttached();
  await page.evaluate(() => window.__fakeCamera.setImage("photo:sheet"));
  await expect(page.locator("#stage-link-qr")).toHaveClass(/completed/, { timeout: 30_000 });
});

test("downloads a game's codes to print, as QR and Aztec pairs that read back, with the writer served by the game", async ({
  page,
}) => {
  const fetched: string[] = [];
  await page.route(/jsdelivr|unpkg/, (route) => (fetched.push(route.request().url()), route.abort()));
  await page.goto("/game/rules-demo");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "QR codes" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("rules-demo.printables.zip");
  const files = unzipSync(readFileSync(await file.path()));
  expect(Object.keys(files).sort()).toEqual(
    ["hello", "lamp", "door", "sesame"].flatMap((code) => [`${code}.aztec.png`, `${code}.qrcode.png`]).sort(),
  );
  for (const [name, format] of [
    ["sesame.qrcode.png", "QRCode"],
    ["sesame.aztec.png", "Aztec"],
  ] as const) {
    const [read] = await readBarcodes(new Blob([files[name]]), { formats: [format] });
    expect(read?.text).toBe("sesame");
  }
  expect(fetched).toEqual([]);
});

test("takes codes typed in with Q, by mouse without a camera: they place elements and answer the riddle", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/game/rules-demo/play?noCamera=true");
  await page.locator("#demo-title").click();
  await page.locator("#stage-link-qr").click();
  await expect(page.locator("#qr-card")).toBeHidden();
  const type = async (text: string) => {
    await page.mouse.move(400, 300);
    await page.keyboard.press("q");
    const panel = page.getByRole("form", { name: "Type a QR code" });
    await panel.getByRole("textbox").fill(text);
    await panel.getByRole("textbox").press("Enter");
    // To the page, as an answer that completes the stage can close the panel first, on a slower machine
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  };
  await type("hello");
  await expect(page.locator("#qr-last")).toHaveText("hello");
  await expect(page.locator("#qr-card")).toBeVisible();
  expect(await page.locator("#qr-card").evaluate((element) => element.style.transform)).toMatch(/^matrix3d\(/);
  await type("sesame");
  await expect(page.locator("#stage-link-qr")).toHaveClass(/completed/, { timeout: 30_000 });
});
