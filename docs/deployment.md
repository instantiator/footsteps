# Deployment

## Serving locally

`./start-static.sh` builds the static site (the app, then the docs at `/docs/`) under the base path `/`, and serves it with `vite preview` on <http://localhost:4173>, and on the local network (`--host`), so the [game guide](#the-game-guides-progress-relay) opens on other devices. `./start-static.sh --private` serves it on this machine only. Any `vite preview` options pass through, e.g. `./start-static.sh --port 8080`.

### The game guide's progress relay

A game with a guide sends its progress (`GameProgressData`: the stage and challenge on show, and those solved) to `POST /api/<game>/progress` whenever it changes. Its guides listen on `GET /api/<game>/progress`, a Server-Sent Events stream that starts with the latest progress, so a guide can join at any time. `GET /api/address` gives the server's network addresses, for the guide's QR code. The relay is middleware in both `vite dev` and `vite preview` (`scripts/progress-relay.ts`, registered in `vite.config.ts`), and keeps the progress in memory. `npm run dev` serves this machine only, so its guide has no network address: start it with `npm run dev -- --host` to open the guide on another device. On static hosting such as GitHub Pages there is no relay: the game's sends fail quietly, and the guide says it is disconnected. Anyone on the network can read the app and post progress, which suits a family game on a home network.

## Workflows

On every push to `main`, GitHub Actions runs checks. The GitHub Pages deploy that used to follow is disabled: the site is served locally instead (see [serving locally](#serving-locally)). To re-enable it, uncomment the `deploy` job at the end of `check.yaml`.

See:

- `.github/workflows/check.yaml`
- `.github/workflows/deploy-pages.yaml`

Ensure that **GitHub Pages** is enabled in the repository settings, with **GitHub Actions** as the source.

The site's base path (`/<repo-name>/`, or `/` on a custom domain) is read from the Pages settings at deploy time, so renaming the repository or adding a custom domain needs no code changes.

See also:

- [GitHub Pages](dev-overview.md#github-pages) in the developer overview.

## Base path

Pages serves this repository at `/<repo-name>/`, or at `/` on a custom domain.

This is controlled with `BASE_URL`.

Vite uses it for asset URLs, React Router uses it as the router's `basename`, `finish-static-build.sh` uses it to place the pages, and the app reads it as `import.meta.env.BASE_URL`.

**Deployments** set `BASE_URL` from the Pages settings (`actions/configure-pages`'s `base_path`).

**Local and PR builds** (`npm run build:gh-pages`) default `BASE_URL` to `/footsteps/`. This is set in `package.json`.

`npm run dev`, `npm run build`, and `npm run preview` use `/`.

## Documentation

`npm run build:gh-pages` also builds the documentation site. VitePress renders `docs/` and TypeDoc's HTML from `docs/tsdoc/` is copied in, so the whole site is published at `<base>docs/` alongside the app. Dead links in `docs/` fail that build, so the documentation is checked before it deploys.
