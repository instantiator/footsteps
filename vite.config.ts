import { readFileSync, statSync } from "node:fs";
import { extname, join, resolve } from "node:path";
import { reactRouter } from "@react-router/dev/vite";
import type { Plugin } from "vite";
import { defineConfig } from "vitest/config";
import { progressRelay } from "./scripts/progress-relay.ts";

/** Whether the static build has a file at a path. */
const isBuiltFile = (path: string) => statSync(path, { throwIfNoEntry: false })?.isFile() ?? false;

/**
 * What GitHub Pages does with a GET for `pathname`, served from `outDir` under `base`: serve what's there, redirect a
 * page's address to the one with its trailing slash, or answer 404 with `404.html`. Until `404.html` exists (the
 * build's own prerender serves through here too) a missing address is served as normal.
 */
const pagesAnswer = (outDir: string, base: string, pathname: string): "serve" | "redirect" | "not-found" => {
  if (!pathname.startsWith(base) || extname(pathname) !== "") return "serve";
  const path = join(outDir, pathname.slice(base.length));
  if (isBuiltFile(path)) return "serve";
  if (isBuiltFile(join(path, "index.html"))) return pathname.endsWith("/") ? "serve" : "redirect";
  return isBuiltFile(join(outDir, "404.html")) ? "not-found" : "serve";
};

/**
 * Serves the static build as GitHub Pages does, so the static browser tests see what players get. `vite preview`
 * would serve the home page's HTML at a page's address without its slash, and at an address with nothing at it, which
 * then fails to hydrate.
 */
const servedLikePages = (): Plugin => ({
  name: "served-like-pages",
  configurePreviewServer(server) {
    const { base, root, build } = server.config;
    const outDir = resolve(root, build.outDir);
    server.middlewares.use((req, res, next) => {
      const address = req.url ?? "/";
      const queryAt = address.includes("?") ? address.indexOf("?") : address.length;
      const [pathname, query] = [address.slice(0, queryAt), address.slice(queryAt)];
      const answer = req.method === "GET" ? pagesAnswer(outDir, base, pathname) : "serve";
      if (answer === "serve") return next();
      if (answer === "redirect") res.writeHead(301, { Location: `${pathname}/${query}` }).end();
      else
        res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" }).end(readFileSync(join(outDir, "404.html")));
    });
  },
});

/**
 * Relays a game's progress to its guides, under both `vite dev` and `vite preview` (see `scripts/progress-relay.ts`).
 * It goes before `servedLikePages`, which would answer its addresses with a 404.
 */
const progressRelayPlugin = (): Plugin => ({
  name: "progress-relay",
  configureServer(server) {
    server.middlewares.use(progressRelay(server.config.base, () => server.resolvedUrls?.network ?? []));
  },
  configurePreviewServer(server) {
    server.middlewares.use(progressRelay(server.config.base, () => server.resolvedUrls?.network ?? []));
  },
});

// https://vitejs.dev/config/
export default defineConfig({
  base: process.env.BASE_URL ?? "/",
  // The React Router plugin builds the app; vitest compiles JSX itself and must not load it. The relay comes first
  plugins: [progressRelayPlugin(), !process.env.VITEST && reactRouter(), servedLikePages()],
  // The vision worker is a module worker that loads MediaPipe's runtime with a dynamic import
  worker: { format: "es" },
  // The tracking models (tfjs, in the CharacterCanvas chunk, ~1.55 MB) load only where the camera is used, and can't be
  // split smaller; the limit sits just above them, so a chunk that outgrows them still warns
  build: { chunkSizeWarningLimit: 1600 },
  // Scan every source file when the dev server starts: dependencies reached only from routes or the vision worker
  // were otherwise found mid-page-load, and the re-bundle that followed failed that page's imports
  optimizeDeps: { entries: ["src/**/*.{ts,tsx}"] },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: "./tests/setup.ts",
    globalSetup: "./tests/globalSetup.ts",
    include: ["tests/**/*.test.{ts,tsx}"],
    // In GitHub Actions: annotate failures and write a job summary, plus a JUnit file for the run's artefacts and the
    // JSON results that scripts/test-summary.ts summarises
    ...(process.env.GITHUB_ACTIONS === "true" && {
      reporters: ["default", "github-actions", "junit", "json"],
      outputFile: { junit: "test-results/junit.xml", json: "test-results/vitest.json" },
    }),
  },
});
