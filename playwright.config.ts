import { defineConfig, devices } from "@playwright/test";

/** A port of its own, so the suite never picks up (or fights with) a developer's dev server; `PLAYWRIGHT_PORT` lets suites in two worktrees run at once. */
const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 5180);

/** `E2E_STATIC=1` runs the suite against the static build, as deployed, instead of the dev server. */
const STATIC = process.env.E2E_STATIC === "1";

/**
 * Browser tests run the real camera pipeline in Chromium, against a fake webcam feed.
 *
 * They need the Chromium browser (`npx playwright install chromium`) and, each run,
 * network access to download the vision model.
 */
export default defineConfig({
  testDir: "./tests/browser",
  timeout: 180_000,
  fullyParallel: false,
  // Spec files share the workers, each running its tests in order. Two suit CI's 4-core runner; locally, Playwright's
  // default (half the cores). The benchmarks time the machine, so they run alone.
  workers: process.env.VISION_BENCH || process.env.QR_BENCH ? 1 : process.env.CI ? 2 : undefined,
  retries: 1,
  // The JSON results feed scripts/test-summary.ts; in CI, failures are also annotated on the run
  reporter: [
    ["list"],
    ["json", { outputFile: "test-results/browser-results.json" }],
    ...(process.env.CI ? [["github"] as const] : []),
  ],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
    launchOptions: {
      args: [
        // The preview plays a stream without audio; let it start without a user gesture
        "--autoplay-policy=no-user-gesture-required",
        // Headless Chromium defaults to software WebGL; Metal makes segmentation fast enough to test
        // ...and WebGPU is off unless enabled, which the vision benchmark compares against WebGL
        ...(process.platform === "darwin" ? ["--use-angle=metal", "--enable-unsafe-webgpu"] : []),
      ],
    },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: STATIC
      ? `npm run build && npm run preview -- --port ${PORT} --strictPort`
      : `npm run dev -- --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI && !STATIC,
    timeout: STATIC ? 300_000 : 120_000,
  },
});
