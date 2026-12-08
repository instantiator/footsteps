import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";
import type { GameQrData } from "../../src/entities/data/scenes/GameQrData";
import { openCameraGame, seedCalibration } from "./fixtures/cameraGame";
import { installFakeCamera } from "./fixtures/fakeCamera";

const wasm = readFileSync("node_modules/zxing-wasm/dist/writer/zxing_writer.wasm");
prepareZXingModule({
  overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) },
});

/** A QR code for the text, as a PNG data URL, each module `scale` pixels with a quiet zone round it. */
const qrPng = async (text: string, scale = 8): Promise<string> => {
  const { image, error } = await writeBarcode(text, { format: "QRCode", scale });
  if (!image) throw new Error(`could not make a QR code: ${error}`);
  return `data:image/png;base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}`;
};

/** Where the codes the camera reads are shown on the title screen. */
const CSV = "#qr-csv";

/** The title screen's template: the codes read, listed. */
const LISTING = `<p id="qr-count">{{game.qr.count}}</p><p id="qr-csv">{{game.qr.csv}}</p>`;

/** Opens the game with its title screen reading QR codes with these settings, and showing this template. */
const openReadingGame = (page: Page, photos: Record<string, string> = {}, qr: GameQrData = {}, content = LISTING) =>
  openCameraGame(page, {
    photos,
    change: (game) => {
      const title = game.scenes.find(({ purpose }) => purpose === "game-overview-title");
      if (!title) throw new Error("the game has no title screen");
      title.qr = { enabled: true, ...qr };
      title.component = {
        type: "template",
        data: {},
        foregroundTemplate: {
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

test("reads a code the camera sees into game.qr, with the reader served by the game", async ({ page }) => {
  const fetched: string[] = [];
  await page.route(/jsdelivr|unpkg/, (route) => (fetched.push(route.request().url()), route.abort()));
  await openReadingGame(page, { door: await qrPng("door") });
  await page.evaluate(() => window.__fakeCamera.setImage("photo:door"));
  await expect(page.locator(CSV)).toHaveText("door", { timeout: 30_000 });
  await expect(page.locator("#qr-count")).toHaveText("1");
  expect(fetched).toEqual([]);
});

test("reads several codes at once, turned, in the order they appeared", async ({ page }) => {
  await openReadingGame(page);
  const [first, second] = [await qrPng("first, with a comma", 6), await qrPng("second", 6)];
  await showCodes(page, [{ src: first, x: 0.3, y: 0.5, turn: 30, size: 200 }]);
  await expect(page.locator(CSV)).toHaveText('"first, with a comma"', { timeout: 30_000 });
  await showCodes(page, [
    { src: first, x: 0.3, y: 0.5, turn: 30, size: 200 },
    { src: second, x: 0.75, y: 0.5, turn: -60, size: 180 },
  ]);
  await expect(page.locator(CSV)).toHaveText('"first, with a comma",second');
});

test("forgets a code once it has been gone longer than the hold", async ({ page }) => {
  await openReadingGame(page, { door: await qrPng("door") });
  await page.evaluate(() => window.__fakeCamera.setImage("photo:door"));
  await expect(page.locator(CSV)).toHaveText("door", { timeout: 30_000 });
  await page.evaluate(() => window.__fakeCamera.setImage("room"));
  await expect(page.locator("#qr-count")).toHaveText("0");
});

test("outlines codes, and puts an element on one, hidden while there is none", async ({ page }) => {
  const card = `<div id="card" data-qr-position="any" data-qr-orientation-fix="true" style="width:50px;height:50px">hi</div>`;
  await openReadingGame(page, { door: await qrPng("door") }, { outlineStyle: { stroke: "red" } }, LISTING + card);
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
