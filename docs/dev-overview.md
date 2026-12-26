# Developer overview

Footsteps is a Vite + React + TypeScript app. It uses React Router's framework mode to prerender every page to static HTML, served locally by `./start-static.sh` ([ADR 0001](ADRs/0001-replace-vite-react-ssg-with-react-router-framework-mode.md)).

## Prerequisites

- `bash`, `git`, and Node 26: `.nvmrc` names the version CI and deployment use (`nvm use` picks it up), and `engines.node` in `package.json` the minimum (LTS from 2026-10-28)
- Tool versions come from `package-lock.json` alone. The scripts run tools with `npx --no-install`, so a missing tool fails rather than downloading the latest. Run `npm ci` first. `dev-qual/scripts/check.sh` runs `markdownlint` from your PATH, so locally either put `node_modules/.bin` on your PATH or install the same version globally (`npm i -g markdownlint-cli@0.49.1`). CI uses the project's copy.
- [Code formatting configuration](code-formatting.md)
- The `dev-qual` submodule: `git submodule update --init`

## Layout

| Path                         | What it is                                                                                                                                                                               |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `react-router.config.ts`     | Static build settings: no server, the routes to prerender, the base path                                                                                                                 |
| `src/root.tsx`               | The HTML document every page renders into (head tags, security policy)                                                                                                                   |
| `src/routes.ts`              | Route config: `/`, `/game/:id`, `/game/:id/play`, `/game/:id/calibrate`, `/game/:id/json`, `/game/:id/guide`, `/game/:id/setup`, `/scene-renderer`, `/setup`, `/replay`, `/dependencies` |
| `src/pages/`, `src/Home.tsx` | Route modules (one page each); the home page's tabs are `src/components/landing/Tabs.tsx`                                                                                                |
| `src/components/`            | Game engine UI: layers, scenes, camera, and the game logic in `core/logic/`                                                                                                              |
| `src/config/`                | App config; see [Configuration](configuration.md)                                                                                                                                        |
| `src/vision/`                | Vision models behind one interface, body-part queries, tracking, the worker                                                                                                              |
| `src/providers/`             | React contexts: repository, game data, game state, content cache, music, app config, player registry, spectators                                                                         |
| `tests/`                     | Vitest unit and component tests                                                                                                                                                          |

## Invocations

| Command                        | Does                                                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                  | Dev server on <http://localhost:5173>                                                                                   |
| `npm run build`                | Typecheck, then prerender every page to a static site in `dist/client/`                                                 |
| `npm run build:gh-pages`       | As `build`, under the base path: `$BASE_URL`, or `/footsteps/` if unset; CI tests it (see: [deployment](deployment.md)) |
| `npm run preview`              | Serve `dist/client/` locally                                                                                            |
| `./start-static.sh`            | Build the app and docs, then serve them locally (see: [deployment](deployment.md#serving-locally))                      |
| `npm test`                     | Validate the game data, then run the tests once                                                                         |
| `scripts/run-browser-tests.sh` | Playwright browser tests against a fake webcam, locally and in CI's second stage (see [browser tests](#browser-tests))  |
| `npm run test:run`             | The same: validate `public/game-repository.json`, then run the tests                                                    |
| `npm run validate`             | Validate `public/game-repository.json`: schema, resource files and URLs, resource names, and stage links                |
| `npm run lint:check`           | ESLint, failing on any warning, then Knip (unused files, exports and dependencies; `knip.json`)                         |
| `npm run typecheck`            | TypeScript, no output                                                                                                   |
| `npm run docs:api`             | Regenerate the API reference in `docs/tsdoc/` as HTML from the TSDoc comments, failing on any undocumented export       |
| `npm run docs:dev`             | Documentation site at <http://localhost:5173/docs/>, with live reload (VitePress)                                       |
| `npm run docs:build`           | Build the documentation site into `docs-static/`                                                                        |
| `npm run format`               | Prettier, rewriting files (`format:check` only reports)                                                                 |

`dev`, `build`, `lint`, `preview`, and `test` first run `pre-build.sh`, which regenerates the JSON schemas. `test` also validates the game data. `src/assets/license-report.json`, listed at `/dependencies`, is regenerated at commit time, when `package.json` or `package-lock.json` is staged, and [`docs/webcams.md`](webcams.md) when `src/components/camera/Webcams.ts` or `scripts/webcams-doc.ts` is (`tests/Webcams.test.ts` fails if they disagree).

## Documentation

Served locally by `./start-static.sh`:

- Documentation: <http://localhost:4173/docs/>
- API reference: <http://localhost:4173/docs/tsdoc/>

`docs/` is built as a static site at `/docs/`, served alongside the app by `./start-static.sh`. VitePress renders the Markdown pages with its default theme (sidebar, page outline, and local search), and TypeDoc renders the TSDoc comments in `src/` to HTML in `docs/tsdoc/`. `build-docs-site.sh` builds both and assembles them into `dist/client/docs/`; `start-static.sh` and `npm run build:gh-pages` run it after the app build.

Use `npm run docs:dev` for the Markdown pages locally, and `npm run docs:api` to regenerate the API reference after changing `src/`.

## Quality gate

`dev-qual/scripts/check.sh` runs formatting, lint, typecheck, build, tests, shell/workflow/markdown linters, and an [aislop](https://www.npmjs.com/package/aislop) scan. `--fast` (format, lint, typecheck only) runs as the git pre-commit hook; the full gate runs as the pre-push hook, and in CI on every pull request and push to `main` (`.github/workflows/check.yaml`), which shows test results as annotations and a job summary, with the JUnit file as a downloadable artefact. Before committing, the hook also runs `scripts/pre-commit-fixups.sh`, which runs `scripts/pre-commit-checks.sh` (the data validator's unit tests, the VitePress docs build when `docs/` is staged, and an advisory data check), regenerates the HTML API reference in `docs/tsdoc/` whenever `src/`, `typedoc.json` or `package.json` is staged, and the JSON schemas whenever `src/entities/` is staged, and adds them to the commit. An export without a TSDoc comment fails the commit. aislop compares against `.aislop/ci-baseline.json` (accepted findings) and `ci.failBelow` in `.aislop/config.yml`, and skips generated output listed in `.aislopignore`.

## Unit test output

A unit test fails if it logs a `console.error` or `console.warn` it doesn't expect, including React's act warnings and
jsdom's "Not implemented" messages (`tests/setup.ts`). A test that expects one spies on the console and asserts the
call. Locally, `vitest run` hides the console output of passing tests; `npx vitest run --silent=false` shows it all,
as CI does. The recorded-footage tests print their readings only with `FOOTSTEPS_REPORT=1` (see
[manual testing](testing/manual-testing.md)).

## Browser tests

`tests/browser/` runs the real camera pipeline in Chromium against a fake webcam, covering the
landing page and route split, the silhouette loop, debug changes, preview visibility, camera-off
scenes, image switching, and the game view easing into the camera's shape before its scene fades
in. It isn't part of the pre-push gate, as a run takes about 5 minutes. CI runs it as a second stage, once the quality
gate has passed, and the deploy on main waits for it. An opt-in benchmark compares models on photos of people; see
[camera mode](camera-mode.md#testing).

```bash
npx playwright install chromium  # once
scripts/run-browser-tests.sh
```

The config uses port `5180`, reuses a dev server already running there, and enables Metal on macOS
so headless segmentation is fast enough to test. Locally it runs on half the cores, in CI on 2 workers, and with
`VISION_BENCH` or `QR_BENCH` set on 1, so the benchmarks time the machine alone. `E2E_STATIC=1` runs the suite against
the static build, as deployed, instead of the dev server.

Specs import `test` and `expect` from `tests/browser/fixtures/test.ts`, not `@playwright/test` (ESLint enforces it).
The fixture records everything the browser console prints in every test, and any uncaught page errors, to
`test-results/browser-console/*.jsonl`. A failed test gets its warnings and errors attached. A test fails if the page
prints a warning or error, or throws, unless the test declares the message with `expectConsole(/pattern/)`, as
`tests/setup.ts` does for unit tests; a declared message that never appears fails it too. The fixture file also exports
`pauseClock(page)`, which pauses the page's fake clock safely ahead of now, and installs
`window.__readPixels(canvas)`, which reads a canvas's pixels without Chromium's warning about repeated reads. Its `page.goto` waits until React has hydrated the
page, as a click or a file chosen before then is lost.

CI's runner has no GPU, so the vision model runs on software WebGL, a few frames a second: tests wait on what should
happen (`expect.poll`, `toPass`, a number of model frames), never a fixed time. To try a change that way locally, point
Playwright's `launchOptions.args` at `--disable-gpu --use-angle=swiftshader --disable-features=WebGPU`.

`node scripts/test-summary.ts --playwright test-results/browser-results.json --console test-results/browser-console`
prints a run's summary: test states (flaky counted on its own), console warning and error totals, timings, and the
most frequent messages. CI writes it to each job's summary page, using `--vitest test-results/vitest.json --console
test-results/unit-console` for the unit tests, whose console output `tests/setup.ts` records. See [manual testing](testing/manual-testing.md) for
the checks it does not replace.

## Sample games

Every game in the local repository, `public/game-repository.json`, is prerendered at its own URL. The repository
references one file per game, `public/games/<id>.json`, which the app fetches when a page loads
([game repository data](game-repository-data.md)).

| Game           | Landing page                              | Play page                                      | Game data URL                                  |
| -------------- | ----------------------------------------- | ---------------------------------------------- | ---------------------------------------------- |
| `unicornica`   | <http://localhost:5173/game/unicornica>   | <http://localhost:5173/game/unicornica/play>   | <http://localhost:5173/game/unicornica/json>   |
| `magic-trifle` | <http://localhost:5173/game/magic-trifle> | <http://localhost:5173/game/magic-trifle/play> | <http://localhost:5173/game/magic-trifle/json> |
| `rules-demo`   | <http://localhost:5173/game/rules-demo>   | <http://localhost:5173/game/rules-demo/play>   | <http://localhost:5173/game/rules-demo/json>   |
| `party-games`  | <http://localhost:5173/game/party-games>  | <http://localhost:5173/game/party-games/play>  | <http://localhost:5173/game/party-games/json>  |

- **`unicornica`** (Unicornica blackout, promoted, first in the list): save Planet Unicornica's stars, with a host
  talking to the players and an operator driving every scene from the HUD's manual triggers and keywords
  ([host script](games/unicornica/host-script.md), [operator script](games/unicornica/operator-script.md)). A distress
  call (2D), a spaceship launch, a wizard on a rocky ledge (with jetpacks on the players), creatures on an island map,
  and a spell, mostly 2.5D by camera or else mouse-feet. Its art and sounds are placeholders for now.
- **`magic-trifle`** (Nanny's Magic Trifle): a rhyming Christmas treasure hunt in seven stages, played by mouse in
  2D, with dialogs, scrolls, typed answers and music. Its stages overview turns the camera on (falling back to the
  mouse). Its stage 3 shows two challenges side by side.
- **`rules-demo`** (Demo scenes): a demonstration of 2.5D scenes, rules and state, by camera or by mouse without one.
  Its stages are balloons, pits, depth (walk around), effects, bridge across lava, jump and duck (warm-up and long
  run), lamps, riddle, doors, videos, QR codes and weather; the lamps, riddle and doors are 2D and played by mouse. Its stages
  overview has two candles whose state is saved (`saveState`).
- **`party-games`** (Party games, promoted): Ring collection and Sliding things hero, 2.5D, by camera or else
  mouse-feet, each in smoke at 0.6. Its overview is a 2.5D Memphis-style room, behind the shared Start reset, with a
  tile at the back of the floor for each stage: stand on one for a second to play it. It shares the demo's reset scene, sounds and
  stylesheet (`games/rules-demo/`), with its own templates and `party-games.css`.

## Scene renderer

`/scene-renderer` (<http://localhost:5173/scene-renderer>), linked from the home page's "Setup and design" section as "Scene designer", is a page
for game authors. Paste a scene's HTML for each layer in the **Background (HTML)**, **Interaction (HTML)** and
**Overlay (HTML)** tabs on the left (its `backgroundTemplate`, `interactionTemplate` and `overlayTemplate`), and its CSS
in the **Stylesheet (CSS)** tab, and the right shows it as it would play: in 2.5D, with the mouse as the player's feet
(`mouse-feet`), on the floor saved for the chosen camera or the default floor. Each HTML tab lists, under its HTML, the
template problems and warnings that the validator would report for that layer of a 2.5D scene
(`src/components/core/logic/TemplateChecks.ts`, shared with `scripts/resource-checks.ts`), and its label counts them.
A change to the HTML starts the scene afresh; a change to the CSS restyles it as it plays (it's a `<style>` element
beside the scene). The **Rules (JSON)** tab takes the scene component's `rules` and `initialState`, as one object
(`{ "initialState": { "n": 0 }, "rules": [ … ] }`), compiled as a game's would be: a change starts the scene afresh,
and rules that don't parse or compile are listed as a problem under it while the last ones that worked keep playing.
All the texts are kept while switching tabs. **Wrap lines** wraps long lines in the boxes; **Show floor** outlines the floor
(the game's debug aids); **Default floor** uses the default floor and floor size, as the docs' pictures do, rather
than this browser's calibration (the `defaultFloor` [setting](configuration.md)); and **Camera** plays by camera where
there is one, falling back to the mouse, so **Record**, in the HUD's menu, can make a [debug recording](camera-mode.md#recording).
Each switch restarts the scene.

Its game
(`src/pages/SceneRendererGame.ts`) opens on its stages overview, which is the pasted HTML; it starts with the
[courtyard](tutorials/sample-elements.md#putting-it-together) sample. The
[sample elements](tutorials/sample-elements.md) are captured in it by `CAPTURE_SAMPLES=1 scripts/run-browser-tests.sh
sample-screenshots`, which rewrites `docs/tutorials/images/`.

## Schemas

`pre-build.sh` generates JSON schemas from the TypeScript types:

| Type             | Schema                                       |
| ---------------- | -------------------------------------------- |
| `GameRepository` | `public/schemas/game-repository-schema.json` |
| `GameData`       | `public/schemas/game-data-schema.json`       |

### Clickable elements in templates

Any scene's template makes elements interactive through the scene's [rules](game-data.md#rules-and-state):
a rule names the elements with a CSS selector, and the interactions it accepts (click, mouse, hand, foot, head, body,
any, near, jump, jump-from, jump-onto; see [camera mode](camera-mode.md#how-interactions-work) for what the camera detects). For keyboard
players, also mark each element a player can currently use with `role="button"`, `tabindex="0"`, and a label
(`alt` on an image, or `aria-label`): the scene then treats Enter or Space on it as a click. On the title
screen, Enter or Space anywhere moves on, as a click does. See `public/games/magic-trifle/overview/foreground.html`.

### How rules run

`compileGameRules` (`src/components/core/logic/GameRuleCompile.ts`) compiles every rule expression when the game
loads ([filtrex](filtrex.md)), and `GameDataProvider` reports `rules-error` if one doesn't parse. While playing:

```mermaid
flowchart LR
  click["Click, key, mouse over and out, animationend, transitionend<br/>(GameSceneTemplateComponent)"] --> hook
  camera["Camera frame<br/>(usePlayerInteractions: selectors, elementFromPoint)"] --> hook
  timers["start, every, after<br/>(per shown scene)"] --> hook
  hook["useGameRules<br/>(GameRulesHook.ts)"] -->|"setGameState(prev => fireRules(...))"| state["GameState<br/>(sceneStates)"]
  state -->|"after each change"| whens["runWhens"]
  whens --> state
  state -->|"applyShowResets, save"| provider["GameStateProvider"]
  state -->|"queued sounds, effects, spawns, delays"| hooks["useRuleEffects, useGameEffects,<br/>useDelayedActions"]
  hooks -->|"setGameState(prev => endAction(...))"| state
```

- The engine (`fireRules`, `runWhens`, `applyShowResets`) is pure: each change is a function of the latest
  `GameState`, so no rule receives `setGameState`, and events between renders compose.
- `logic/RuleActions.ts` applies or queues a single action; `logic/ActionRuns.ts` applies rules, and records the
  actions something waits on (named ones, and groups and their parts) in `session.runningActions`. Hooks play what
  is queued and report each end with `endAction`, which fires `actionEnd` rules and moves a series on
  ([ADR 0012](ADRs/0012-action-runs-and-spawning.md)).
- While a template scene has mouse rules, it hit-tests the resting pointer each frame, so elements moving under a
  still pointer enter and leave it; `useMouseFeet` stands the feet again each frame.
- Scene state lives in `GameState.sceneStates`, keyed by scene scope (`overview:<purpose>`,
  `stage:<id>:shared`, `challenge:<stage>:<challenge>:<purpose>`), and is saved with the progress.
- `GameSceneTemplateComponent` patches its HTML in place with idiomorph, after DOMPurify, so elements keep
  their transitions. Its container carries `data-scene-scope`, which the camera uses to find a scene's elements.
  Spawned copies (`effects/Spawns.ts`) carry `data-spawned`, which the morph keeps.
- See [ADR 0006](ADRs/0006-display-rules-and-state.md) for why it is built this way.

### Validate data

Both scripts check a data file against its JSON schema, then check that everything it names can load. A repository's referenced games are followed to their files, each checked against the game schema; a game referenced by `url` is only checked for answering:

- every `resources` target and scene template source: `local` paths under the site root (`public/`), `relative` paths beside the file the game is in, and `url`s with an HTTP request (10 second timeout);
- every resource name used by `sounds`, `stylesheets`, a dialog's `imageResource` and page `media` is defined in `resources`;
- the game's rules compile, as the game checks them when it loads (`GameRuleCompile.ts`): expressions, effects, and how challenges shown together are set up. The script imports the app's code, whose imports leave off `.ts`, so the shell scripts load `scripts/resolve-ts.ts` with `node --import` to add it.

Problems are printed with the field's JSON path and the resolved file or URL, and the script exits non-zero. A `url` resource whose host answers with an error status is a problem; one whose host can't be reached at all (offline, or an outage) is a warning, which doesn't fail validation. In GitHub Actions, warnings are also printed as annotations, so they show on the run's summary. Add `--skip-urls` to check local files only.

```bash
./validate-repository.sh public/game-repository.json
```

```bash
./validate-game.sh path/to/some-game.json
```

A standalone game's `relative` targets resolve beside its own file, as they do when a repository references it; pass `--repository-root <dir>` to resolve them elsewhere. `npm run validate` checks the site's own repository, and `npm test` runs it first, so the pre-push hook and CI block on invalid data. At pre-commit, `scripts/pre-commit-checks.sh` runs the validator's unit tests (blocking) and the data check with `--skip-urls` (advisory).
