import { readFileSync } from "node:fs";
import { test } from "@playwright/test";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";

const wasm = readFileSync("node_modules/zxing-wasm/dist/writer/zxing_writer.wasm");
prepareZXingModule({
  overrides: { wasmBinary: wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) },
});

/** How many frames each case reads; the median is reported. */
const SCANS = 30;

/** How many codes are in a frame, in each case. */
const COUNTS = [1, 4, 8];

/** A code for the text as a PNG data URL. */
const png = async (text: string, format: "QRCode" | "Aztec"): Promise<string> => {
  const { image, error } = await writeBarcode(text, { format, scale: 5 });
  if (!image) throw new Error(`could not make a code: ${error}`);
  return `data:image/png;base64,${Buffer.from(await image.arrayBuffer()).toString("base64")}`;
};

// Only runs when asked, as it measures rather than checks: QR_BENCH=1 scripts/run-browser-tests.sh qr-bench
// Times the game's own QR worker on 1280x720 frames, with each reader, QR and Aztec codes, 1, 4 and 8 to a frame.
test.skip(!process.env.QR_BENCH, "set QR_BENCH=1 to run the QR benchmark");

test("times each QR reader on 720p frames", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/");
  const rows: string[] = ["| Reader | Format | Codes | Read | Median ms |", "| --- | --- | --- | --- | --- |"];
  for (const format of ["QRCode", "Aztec"] as const) {
    const codes = await Promise.all([...Array(8).keys()].map((i) => png(`code-${i}`, format)));
    for (const reader of ["native", "zxing"] as const) {
      for (const count of COUNTS) {
        const result = await page.evaluate(
          async ({ sources, reader, scans }) => {
            const images = await Promise.all(
              sources.map(
                (src) =>
                  new Promise<HTMLImageElement>((resolve) => {
                    const image = new Image();
                    image.onload = () => resolve(image);
                    image.src = src;
                  }),
              ),
            );
            const canvas = new OffscreenCanvas(1280, 720);
            const context = canvas.getContext("2d");
            if (!context) throw new Error("no 2D canvas");
            context.fillStyle = "#777";
            context.fillRect(0, 0, 1280, 720);
            images.forEach((image, i) =>
              context.drawImage(image, 40 + (i % 4) * 310, 60 + Math.floor(i / 4) * 330, 220, 220),
            );
            const worker = new Worker("/src/vision/qr/qr.worker.ts", { type: "module" });
            const read = async () => {
              const bitmap = await createImageBitmap(canvas);
              return new Promise<{ ms: number; reader: string; codes: unknown[] }>((resolve) => {
                worker.onmessage = ({ data }) => resolve(data);
                worker.postMessage({ bitmap, reader }, [bitmap]);
              });
            };
            await read(); // warms the reader up
            const times: number[] = [];
            let last = await read();
            for (let i = 0; i < scans; i++) {
              last = await read();
              times.push(last.ms);
            }
            worker.terminate();
            times.sort((a, b) => a - b);
            return { median: times[Math.floor(times.length / 2)], used: last.reader, found: last.codes.length };
          },
          { sources: codes.slice(0, count), reader, scans: SCANS },
        );
        rows.push(`| ${result.used} | ${format} | ${count} | ${result.found} | ${result.median.toFixed(1)} |`);
      }
    }
  }
  console.log(rows.join("\n"));
});
