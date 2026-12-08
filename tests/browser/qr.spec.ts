import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";
import { openCameraGame } from "./fixtures/cameraGame";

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

/** Opens the game with its title screen reading QR codes, and listing them. */
const openReadingGame = (page: Page, photos: Record<string, string> = {}) =>
  openCameraGame(page, {
    photos,
    change: (game) => {
      const title = game.scenes.find(({ purpose }) => purpose === "game-overview-title");
      if (!title) throw new Error("the game has no title screen");
      title.qr = { enabled: true };
      title.component = {
        type: "template",
        data: {},
        foregroundTemplate: {
          sourceType: "embedded",
          content: `<p id="qr-count">{{game.qr.count}}</p><p id="qr-csv">{{game.qr.csv}}</p>`,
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
