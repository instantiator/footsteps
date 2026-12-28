# Outstanding issues

Deferred work, each with the condition that says when to act on it.

**Open issues: 61** (each `##` heading below is one issue; update this count whenever an issue is added or removed).

## The game guide's progress relay

The game guide follows the game through a relay in the Vite server (`scripts/progress-relay.ts`, ADR 0015). It is the
_current_ best solution, for family games played on one home network. We'd prefer to find another solution, or bite
the bullet and use non-static hosting, or abandon the live progress feature in future. While it stays, the site needs
`vite preview` (or the dev server) for live progress, and anyone on the LAN can post progress.

**Act when:** before the next game that's played away from this machine's LAN, or that's deployed to GitHub Pages
again. Choose between a hosted realtime service, a small server of our own, or dropping live progress (the guide
works unfollowed).

## Unicornica placeholders

Unicornica blackout (006.00.01) is built with placeholder art and sounds, listed under "Outstanding placeholders" in
`docs/prompts/006.00.00.prompt - unicorn game draft 1.draft.md`: the map's sections (rounded rectangles) and both
pieces of music (Magic Trifle's). The host script's lines are bracketed descriptions. From 006.00.03: the spell's quake
rumble (`shared/rumble.mp3`, filtered brown noise from ffmpeg). Since 006.03.01, the creatures speak their recordings,
but reindeer-2, the striped dino and the yellow dino still mumble (`shared/mumbling-*.mp3`, sliced), and the wizard is
a speaking caricature cut from a photo, standing in for his video.

**Act when:** each real asset or line arrives. Replace the file or resource, and retime what depends on it: the
stars start popping 1 s into _dun dun dun_, on its long note; the map's `data.areas` follow the picture. A new voice
goes through `scripts/unicornica/voices.sh`. When the wizard is filmed, follow "Restoring the Crumbles video" in
`docs/prompts/006.03.01.plan - voice recordings.md`; the video's `translate` follows the empty space under his feet.

## Unicornica's 006.05.07 changes, checked only in headless Chromium

The ledge's stars now fill the screen's top fifth (a `screen-background`), checked with sample calibrations, not the
day's. Its main-thread time fell from 98 to 42 ms/s headless, with no players on screen. The voices were rebuilt to
the title music's loudness (`scripts/unicornica/voices.sh`), by measurement only.

**Act when:** at the next set-up with the real camera and screen. Check that no star is hidden behind the mountains
at that calibration (if some are, lower the stars' `top` in `ledge.background.html`). Watch the HUD's fps on the
ledge with players stepping off. Listen to each voice over the music: if one sounds squashed, ease the script's
`COMPRESSOR`; if a caricature's mouth stays shut while it talks, lower its `data-quiet-threshold` from -30.

## Unicornica's launch lighting flickered once

In one run the ship's room flickered as it dimmed for the launch, instead of fading over 1.5 s (`--ship-dark` in
`unicornica.css`). A re-test on 2026-12-25 faded smoothly, and the cause wasn't found; other work was in progress then.

**Act when:** it flickers again. Note what ran just before (other changes in progress, the camera, load). Then record
the launch, and compare `--ship-dark` on `.ship-room`, `.ship-dark` and `.ship-floor` frame by frame, to see if one
of them restarts its transition.

## Unicornica needs a camera check

The jetpacks (placed at 35% down each player's outline), the jet past the ledge's edge, the seat lights and standing
on the map have only been tested with mouse-feet. Wizard playback is untested in Safari (HEVC with alpha), as are the
rocket fades' volume levels. From 006.00.02: the static players leave the map in and arrive in, rocks in front of
real players on the ledge, the reindeer-icorns' entry from off screen, squatting on the longer seat pads, and how the
dimmed ship and the view screen look on the projector. From 006.00.03: real players standing on the painted floors
of the island's places (the art is anchored to the screen's bottom), the creatures' scale beside them, the spell's
legibility on the projector, and the finale's dancers in their line behind the players. From 006.02.00:

- the 1.5× creatures standing further back, beside real players;
- remain visible with real silhouettes: whether the per-creature thresholds (0.25, and 0.1 for the dinos), ranges and margins suit, whether camera jitter makes creatures twitch, and the HUD fps with several players;
- a camera browser spec for remain visible, which waits on the fake-camera fixtures taking a game other than the default. The silhouette sums are unit-tested (`tests/RemainVisible.test.ts`).

From 006.03.04:

- Crumbles materialising out of static, and the jet under his feet, on the projector;
- the stars' bursts as they pop: whether they're bright enough, or too big when they pop quickly;
- whether the finale's dancers dance in step with real players. Their own random hops and leans (`data-bounce-factor`, `data-lean-factor`) put them out of step, so they now have neither; a browser test checks they stay in step with motion on.

From 006.04.01:

- the clue scrolls' legibility and glow on the projector, from where the players stand, and whether a scroll at the top of the screen hides a creature or what the players need to see.

**Act when:** the next camera session. Add these as steps to its instructions.

## Unicornica's operator notes are incomplete

006.04.01 added the HUD's Operator notes panel and challenge `notes`. Only the kitty-corn's challenge has any so far,
from the prompt (`docs/prompts/006.04.00.prompt - clue visualisations.md`): "We don't have all the operator notes yet".

**Act when:** the user supplies notes for more challenges. Add each as its challenge's `notes` in
`public/games/unicornica.json`.

## TypeScript 7 upgrade blocked by typescript-eslint

TypeScript 7.0.2 is the latest release, but typescript-eslint 8.74.0 (latest, checked 2026-11-30) still accepts `typescript >=4.8.4 <6.1.0`, so the project is on TypeScript 6.0.3.

**Act when:** `npm view typescript-eslint peerDependencies.typescript` accepts 7.x. Then bump `typescript` and run `dev-qual/scripts/check.sh` with a clean cache (`rm -rf node_modules/.tmp`).

## Camera session 3 is owed

Everything since camera session 2 that only real hardware can show is in one session's steps:
[camera session 3's instructions](testing/sessions/2026-12-XX-camera-session-3.instructions.md). It starts with quick
questions, as sessions 1 and 2 already showed much of it. It covers:

- camera mode on a real webcam: the vision defaults (2 hands and 2 feet, 10 fps or more, against `movenet`), flicker,
  trails, fading out, soft edges, and hops and jumps;
- tracking from behind (record what's found in [ADR 0010](ADRs/0010-player-tracking-from-behind.md), and tune
  `cameraDepthWindowMs` and `cameraDepthDeadband`);
- player effects with two players crossing;
- floor placement's sorting, and floor surfaces on a screen that isn't 16:9;
- jump and duck's thresholds, and whether a still mouse misses its first obstacles;
- the setup planner in a real room, with its 2.5D view;
- the demo's balloons, effects and overview candles;
- session 2's fixes (G3–G14), each a step, and the bridge's new landing;
- dialogs by hand;
- videos and transitions in Chrome and Safari (HEVC transparency, sound, a transition hiding the players);
- QR and Aztec codes: reading distance, angles, a phone's screen, the demo's QR triggers (exits too), the fps cost,
  and the browser's own reader against zxing;
- the sliding things hero: chest-height reach, the depth tolerance (`data.reach`), whether a shape and its shadow can
  score twice, and the speed knobs; whether children reach its shapes at 2/3 of waist height; whether its shapes fade
  in front of a player at the very front (an item's z-index is capped at depth 100, so it ties with a player there,
  and the page's order decides);
- debug recordings in Safari, with `recordingModelFrames`;
- device notices, sleep and resume, the offline warning, and the iPhone's full screen.

**Act when:** before a game ships with camera mode, or when a camera, Safari and a phone are next to hand. Remove what
passes from this list, and give anything that fails its own issue.

## Gap filling is off by default

`VITE_CAMERA_FILL_GAPS` fills parts of a player the model missed for one frame. It is off because it can smear fast
limbs, and it hasn't been seen on a real camera.

**Act when:** players report limbs (often legs) flickering while the rest of them is steady. Then try
`?cameraFillGaps=true` in the same room, and make it the default if limbs stop flickering without visible smears.

## Head box is approximate for MediaPipe and MoveNet

Those models give ears and eyes, not the head's outline, so the head's top and bottom come from typical
proportions (`PoseGeometry.ts`), not the mask.

**Act when:** a game uses `head` interactions with `mediapipe` or `movenet`, and they fire in the wrong place.
Then measure the head's extent from the mask above the shoulders.

## A stranger can inherit a removed player's note

A new person appearing near where a removed player was lost inherits their removal, so someone walking through that place can drop out of play ([player tracking](player-tracking.md#limits)).

**Act when:** a tester hits this in play. Then limit how long a note lasts, or how close counts, by what they were doing.

## Near rules scan the mask each frame

Each near rule looks at the circle around its element, for each player, every frame. The bench shows no cost with one rule and one person.

**Act when:** the bench's `monitor-ms` is over 2 ms with near rules in a game. Then share the scan between rules, or do it at a lower resolution. Sharing only pays off with many near rules and players; [prompt 988](prompts/988.00.00.prompt%20-%20body%20segmentation%20improvements.md) watches `monitor-ms` while it changes the vision pipeline.

## Covering is sampled at one point per body part

A hand (or foot, or head) only counts on an element where that element is on top. That is tested at one point: the
middle of where the hand overlaps the element (one `elementFromPoint` per body part, `visibility` in
`PlayerMonitor.ts`; the mouse's feet likewise, at the middle of their footprint's points over it, in
`MouseFeetHook.ts`). If the element is mostly hidden behind another, that point can land on the hidden part, so a
touch on its visible sliver is missed, or on the sliver, so a hand mostly over the hidden part fires it. No game
layers interactive elements like this yet.

**Act when:** players report partly covered elements firing when they shouldn't, or not firing when they should.
Then sample a small grid (eg. 3×3) across the overlap, and compare the fraction on top with the threshold; it costs up
to nine `elementFromPoint` calls per body part.

## Documentation site runs on a VitePress pre-release

`docs/` is rendered by `vitepress@2.0.0-alpha.21` (the latest pre-release, 2026-11-30; no beta yet). VitePress 1.6.4 is the latest stable release, but it pins Vite 5, whose bundled esbuild carries two dev-server advisories ([GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99)), which failed the dependency audit. The 2.0 line uses the project's Vite 8, so `npm audit` reports nothing. Its config and default theme match 1.x, but it may change between pre-releases.

**Act when:** VitePress 2.0 is released stable. Then bump `vitepress`, run `dev-qual/scripts/check.sh --comprehensive` and `npm run build:gh-pages`, and remove this entry.

## The camera's other models load from Google at play time

The default model (BodyPix MobileNetV1 0.75, stride 16, 2-byte weights) and Magic Trifle's DynaPuff font are served
with the app (004.01.01). The other models still load from Google's storage when chosen (other BodyPix settings,
MoveNet from Kaggle, MediaPipe's `.task` and `.tflite` files). Offline, choosing one shows no silhouette, and play
continues by clicks. The landing page warns when offline, and the README says what needs the internet.

**Act when:** a game uses a model other than the default, or [prompt 988](prompts/988.00.00.prompt%20-%20body%20segmentation%20improvements.md)
makes another the default. Then bundle it as `scripts/fetch-models.sh` does BodyPix's.

## shellcheck version comes from the CI runner

CI uses the shellcheck that ships with `ubuntu-latest`, so its version changes when GitHub updates the runner image,
and may disagree with a local install. Every other tool is pinned in `package-lock.json`, `.nvmrc` or `check.yaml`.
This isn't serious.

**Act when:** a runner update changes shellcheck significantly (a finding appears in CI but not locally, or the
reverse). Then update the local version to match, or install a pinned release in `check.yaml`, as actionlint is.

## Mouse-feet has no body for player effects

In `mouse-feet` the pointer's feet are drawn ([002.03.18](prompts/002.03.18.prompt%20-%20mouse-feet%20avatar.md)), but
they aren't a player in the registry, with a silhouette and states, which is what effects that act on players
(`player-fall`, `players`, `.player-*` targets) work on. So those effects can't run, and a scene that uses them must
be able to be in `camera` mode. The session's player count stays 0.

**Act when:** [996 (player avatars)](prompts/996.00.00.prompt%20-%20player%20avatars.md) is planned. Make the mouse-feet
avatar a registry player there, and let player effects act on it.

## The vision model sees the whole camera picture in 2.5D scenes

A 2.5D scene crops what the player sees to the floor, but the vision model is still given the whole picture. Cropping
its input too (with a margin, so feet at the front and arms past the sides aren't lost) was deferred, unbuilt:

- With the default floor (8–92% across, down to 90%), a margin of a tenth of the picture's width already reaches every
  edge, so the model's crop would be the whole picture: no faster, and nobody shown larger.
- The vision bench's photos are 960 px wide, the model's input width, so showing a crop of them larger adds no detail.
  The bench can't show the gain that matters, people at the back being found more often.
- Masks and key points would have to be mapped back to the whole picture, which costs a copy per person per frame.

**Act when:** players calibrate floors narrower than about 60% of the picture's width, or the bench gets
back-of-room photos at 1280 px or more. Then crop `detectFrame`'s input in `CharacterCanvas.tsx` to the floor's
crop plus a margin, map the results back, and compare the bench's people, feet and inference time with and without it
([ADR 0005](ADRs/0005-vision-models.md)).

## A camera's "System default" floor stays when the default changes

Floors are saved per camera configuration chosen on the landing page (`cameraKeyOf` in `FloorCalibration.ts`), so
"System default" is one camera. If the system's default camera changes, its old floor is still used.

**Act when:** a player reports a misaligned floor after switching cameras, or the landing page starts saving the
camera a stream really uses. Key floors by the stream's resolved device id instead.

## Large surface boxes are drawn at a smaller scale

The engine caps a box it sizes at 4096 pixels across or down (`MAX_BOX_PIXELS` in `FloorSurfacePlacement.ts`), and
draws a larger surface at a smaller scale, given by `--floor-unit`. The floor background always hits the cap, as it
reaches back to the horizon, so its texture is drawn at about a pixel a floor unit and magnified near the camera. The
browser rasterises it at screen resolution, so it looked sharp in testing, but a detailed texture could blur.

**Act when:** a floor background's texture looks blurred near the front of the screen. Then draw the floor background
in two parts, a near one at the floor's scale and a far one at a smaller scale.

## Floor placement checks every item every frame

`useFloorPlacement` visits every `[data-floor-y]` item and floor surface on each animation frame in a 2.5D scene,
reading its layout and writing only what changed. It is O(items), and the games have a few dozen at most.

**Act when:** profiling shows placement taking more than about 1 ms a frame, or a scene has more than about 50 floor
items. Then place on resize, scene change and template mutation instead.

## Rule targets are found every frame

The camera (`frameTargets` in `PlayerInteractionHook.ts`, and `pressTargets` in `CameraPress.ts`) and the mouse's feet
(`targetsAt` in `MouseFeetHook.ts`) run each rule's selector in its scene every frame, as do the hover hit test
(`GameSceneTemplateComponent.tsx`, while a scene has mouse rules) and `useOutOfBounds`. Caching the element lists
until a template renders would miss spawned copies, which are added outside a render, and classes an effect sets, so
it needs those to signal too. The feet hit-test each footprint point inside a target's box; a floor-position gate
(`floorRegionOf` against `viewportToFloor`) could skip the points off a floor area first.

**Act when:** [plan 005.04.01](prompts/005.04.01.plan%20-%20unify%20scene%20layers.md)'s stage 10 or a later
measurement shows one of these in the top three of a frame's script time. Then cache the lists, refreshed on
`TEMPLATE_RENDERED_EVENT`, a spawn, a despawn, an effect and a `cameraRules` change, reading only rects each frame.

## Spectators still cost inference

The model segments the whole frame, so spectators cost as much to find as players; the loop only skips filling their
gaps and drawing them when hidden. Cropping the model's input to the floor would cut inference, but would lose
spectators, and with them their numbers and `resetOnReturn`.

**Act when:** inference on a real camera stays over about 50 ms a frame with spectators in shot, or a game wants a
room full of watchers. Then crop to the floor plus a band around it, and keep notes for those who leave the crop.

## Sample pictures aren't checked against the engine

The [sample elements](tutorials/sample-elements.md) are pictures taken in the scene renderer
(`tests/browser/sample-screenshots.spec.ts`), which only runs with `CAPTURE_SAMPLES=1`. Nothing notices when the
engine starts drawing a surface differently, so the pictures can go stale. The samples' HTML is checked: the
validator finds nothing wrong with any of them, and the docs quote them exactly.

**Act when:** `FloorSurfaces.ts`, `FloorSurfacePlacement.ts` or `FloorPlacement.ts` change how something is drawn, or
a sample changes. Then run `CAPTURE_SAMPLES=1 scripts/run-browser-tests.sh sample-screenshots` and look at the
pictures.

## Party games' smoke is untuned

Ring collection and Sliding things hero both start smoke at 0.6, picked before anyone has seen it by camera. It may
hide the floor's grid, the rails or the shapes, or slow the frame rate.

**Act when:** camera session 3 (step 19b) has looked at both stages. Then change `weather[0].intensity` in each stage's
scene, or drop it, from what the session saw.

## Spawned items only come at random

The sliding things hero picks each shape's rail, shape and colour at random, on a gap that shortens with time. There's
no way to give a set sequence, eg. to put shapes on a song's beats.

**Act when:** a scene is to be set to music, or needs the same run every time. Then add a sequence to the stage's data
(times and rails), read by an index in state, which needs expressions to index arrays, or a `spawn` that takes a list.

## A reward's end is capped at 2.5 s

partycles doesn't always resolve a burst's promise (it pauses while the page is hidden, and in headless Chromium it never resolved), so a named or grouped `reward` ends at `REWARD_END_MS` (2500 ms, `src/components/core/Game.tsx`) if its burst hasn't finished first.

**Act when:** a game waits on a reward whose burst clearly lasts longer or shorter than 2.5 s. Then tune `REWARD_END_MS`, or end on partycles' own completion once it reports it reliably.

## Raised events carry no data

`raise` passes the raising rule's `event` but no values of its own; shared values go through state.

**Act when:** a game needs a raised event to carry a value its listeners can't read from state (eg. from another scene's state). Then add `data` expressions to `raise`, worked out as it fires, as `event.data`.

## Scenes that spawn skip the unmatched-selector warning

A copy's classes can depend on Handlebars branches its template hasn't rendered yet (Jump and duck's `.jd-bat`), so a scene with a `spawn` skips the "matches nothing" check for its targets, checking only each `spawn` and `into`. A typo in such a scene's targets goes unwarned.

**Act when:** a typo in a spawning scene's target goes unnoticed. Then check its targets against every branch of its templates' markup.

## The LifeCam HD-3000's SD field of view is an estimate

The ≈58° for the LifeCam HD-3000 at 640×480 assumes the camera takes a 4:3 picture from the middle of its 16:9 sensor,
keeping its full height. If it scales or crops differently, the figure is wrong, and so is `/setup`'s recommendation
for it.

**Act when:** the SD configuration is used to plan a room, or a calibrated SD floor doesn't match `/setup`'s plan.
Measure it, and record it as `measured`.

## Every Mac's FaceTime camera matches the MacBook Pro's rows

The MacBook Pro's `labelPattern` matches any camera labelled "FaceTime HD Camera", which other Macs use too, so they
are offered its configuration.

**Act when:** another Mac's camera is added to `Webcams.ts`, or one is found to give a different picture. Then tell
them apart, by the label's USB id if the browser gives one.

## A `cameraWidth` query parameter doesn't follow the calibration key

With no configuration chosen, the game opens the camera at `cameraWidth` × `cameraHeight` from the app config,
including the URL's query parameters, but the calibration key uses the size from `.env` alone (`sizeOf` in
`CameraChoice.ts`), which has no access to the URL. A `?cameraWidth=` override can then play at one size with the
floor calibrated for another.

**Act when:** someone uses those query parameters with a 2.5D game. Then have `sizeOf` take the app config the game
uses, or drop the query override for the camera size.

## The calibration picture is sized from an estimated panel height

The calibration page's picture is sized in CSS from the window's height less an estimate of the heading and bar around
it (`.calibration-picture video` in `CalibrationView.css`). The landing page's preview no longer estimates: it fills
the space left with a container query. A wrapped bar or heading can still push the calibration picture past the space
left, when its panel scrolls.

**Act when:** the calibration panel scrolls on a common laptop screen. Then size it as the landing preview is, with a
container query.

## A fall's clip follows the camera's feet, not the drawn player's

With `playerScale` or `motionGain` other than 1, a player is drawn somewhere other than where the camera sees them,
but a fall shrinks and clips them about the camera's feet and the drawn position's floor line.

**Act when:** player size or motion gain is used in a game with falls, and the clip shows in the wrong place.

## The scale spike is kept, but not finished

Player size and motion gain are 1 by default, and set per camera on the calibration page; person-sized items marked
`data-floor-player-sized` shrink with the player. Session 2 found `motionGain` jerky, and that it places players past
the floor's edges. Smoothing between the depth follower's steps, and keeping the placed position on the floor, are in
[prompt 979](prompts/979.00.00.prompt%20-%20scale%20spike%20smoothing%20and%20edges.md).

**Act when:** a game wants motion gain, or the next camera session: try player size alone first.

## No mask at playback for browsers without transparent video

A transparent video needs WebM VP9 (Chrome, Edge, Firefox) or HEVC with alpha (Safari), and HEVC with alpha can only
be encoded on macOS (`scripts/video-alpha.sh` skips it elsewhere, so Safari shows the poster). A "stacked alpha" video
(colour above, matte below) drawn through a canvas would work everywhere from one H.264 file, at a per-frame cost.

**Act when:** a target browser shows neither format, or an author without a Mac needs Safari. Add a stacked-alpha
mode to `scripts/video-alpha.sh` and a canvas-drawn video element.

## The camera doesn't read QR codes in mouse scenes

A mouse or mouse-feet scene with `qr.enabled` takes codes typed in with Q, but doesn't open the camera to read held-up
ones.

**Act when:** a game wants players to hold codes up in a scene played by mouse. Then open the camera for reading
alone, without drawing players.

## Weather's intensity tables are untuned on a real camera

The numbers in `src/components/core/weather/WeatherProfiles.ts` (drop and flake rates, smoke heights, fog radii, flash
timing) were set by eye on a mouse. How rain bands pass a real player, fog holes follow one, and smoke meets ankles is
only checked by [the manual Weather checklist](testing/manual-testing.md#weather).

**Act when:** the next camera session. Tune the tables and record the values kept.

## Weather's canvas fill-rate cost is unmeasured on a laptop

Weather in 2.5D draws on up to seven full-scene canvases, plus the overlay, every frame. A blizzard is the heaviest case.

**Act when:** frame time exceeds 16 ms with weather on a target laptop. Then move drawing to an OffscreenCanvas in a
worker, or use fewer bands.

## Snow settles on the floor, not on items

Flakes land and melt on the floor plane only; they don't settle on the tops of floor-placed items or players.

**Act when:** a game asks for snow on items. Then give floor-placed items a top surface for flakes to land on.

## The weather demo's indicator is dimmed by dark and storm

The Weather stage's indicator is template content, which sits under the weather overlay, so `dark`, storm and fog dim it.

**Act when:** a game needs HUD-like text readable in the dark. Then draw such text above the overlay, or exempt a
`data-` marked layer from it.

## The Scene renderer's preview restarts on every weather pick

Ticking a type or moving an intensity slider rebuilds the scene, and fades the weather in again, as a rule edit does.

**Act when:** designers find it disruptive. Then debounce the picks as the text editors are.

## Games referenced by URL are only checked for answering

`./validate-repository.sh` follows a `relative` reference to its game and checks the game fully (schema, resources,
rules). A `url` reference is only requested, to check that it answers, and is skipped with `--skip-urls`.

**Act when:** the first game is referenced by URL. Then fetch it in `checkReference` (`scripts/resource-checks.ts`) and
run the schema and game checks on it, treating its `relative` targets as URLs beside it.

## Checksums reflow the file they write

`npm run checksums` writes a changed game back through Prettier from compact JSON, so any object that fits on one line
is collapsed. The site's game files are laid out by hand, so the first checksum change would also reflow the rest of
that game's file.

**Act when:** `npm run checksums` changes a game file and its diff shows more than the `sha256` lines. Then write the
checksums into the file's text in place, rather than re-serialising the whole game.

## The HUD asks with the browser's own dialogs

Close, Go to scene, Reset and the other leaving actions ask with `window.confirm`, not the popover in the 005.00
mock-up. They are plain, but they work in the pop-out window too (`askingWindow` in `HudPopout.ts`).

**Act when:** a confirmation is hard to read or answer on the TV or the games master's screen. Then replace `confirmed`
in `HudStyles.ts` with a popover rendered in the window that asked.

## A camera switch closes the pop-out menu

Switching camera reloads the game page, which closes the pop-out (it is a portal of the game's own React tree). The
games master presses ⧉ again.

**Act when:** a games master finds reopening it a nuisance in play. Then make the pop-out its own route, driving the
game over a `BroadcastChannel`, so it survives reloads.

## The operator menu's 007.01 changes are untested by hand

007.01 added **No camera** to the menu's camera panel (Select reloads with `?noCamera=true`, or without it for a
camera) and made the scene list follow the scene the game is in. Unit and browser tests cover them, but no one has yet
tried them on a real camera and game: the steps are under **Camera** and **Scene list** in
[manual-testing.md](testing/manual-testing.md).

**Act when:** the next hands-on session with a camera (camera session 3 or a Unicornica run-through). Then follow
those steps and fix what doesn't hold.

## Native dropdowns may drop the challenge indent

The scene list indents challenges with no-break spaces, but macOS's native dropdown menu showed them flush with their
stages in the first screenshots.

**Act when:** the user finds the list hard to scan. Then prefix challenges with a visible marker (eg. "↳") instead.

## The screen-recording replay test can miss its last frame under load

In a full browser run on 2026-12-13, `recordings.spec.ts` "records the game's screen beside the camera…" ended on
"Frame 46 / 47", not 47, on both tries. Run alone, it passed three times in a row.

**Act when:** it fails again in a full run or in CI. Then wait for the replay to report its last frame, rather than
expecting it straight after the step to the end.

## Manual triggers only override camera presence

A manual trigger's `overrides` can force the `near`, `hand`, `foot`, `head`, `body` and `any` enter/exit pairs, but
not a `when` expression, a QR condition, or an out-of-bounds area.

**Act when:** a game needs the games master to force one of those. Then add another kind of condition to
`GamePresenceCondition`, with its own check that a rule uses it, and give `PresenceOverrides` its idea of "detected".

## The HUD finds sounds by their file extension

**Play sound** lists the resources whose file ends in an audio extension (`soundResources` in
`logic/HudNavigation.ts`), as a resource doesn't say what kind it is.

**Act when:** a game has a sound resource with no audio extension (eg. a URL without one). Then give resources an
optional `kind`, and list those marked `sound` too.

## Two out-of-bounds rules on one element fire only the first

`useOutOfBounds` (`effects/OutOfBoundsHook.ts`) remembers fired elements in one `WeakSet` shared by every
`outOfBounds` rule, so a second rule watching the same element never fires. Found while planning 005.01.

**Act when:** a game has two `outOfBounds` rules that can match the same element. Then key the set by rule as well as
element.

## The HUD listbox isn't a native select

aislop's `jsx-a11y/prefer-tag-over-role` asks for `<select>` and `<option>` in place of the `role="listbox"` and
`role="option"` in `HudListbox.tsx`. The two findings are accepted in `.aislop/ci-baseline.json`: a native select's
options can't lay out in shared columns, so the manual triggers' symbols wouldn't line up (decided in 005.01).

**Act when:** browsers can style `<select>` options as grid rows (customizable select, `appearance: base-select`) in
every browser the game supports. Then replace the listbox with it and drop the two baseline entries.

## deploy-pages prints a punycode deprecation

The deploy job's `actions/deploy-pages@v5` logs `[DEP0040] The punycode module is deprecated`. It's GitHub's action, not
our code, and v5.0.1 (2026-09-01, checked 2026-12-19) is its latest release, which `@v5` already uses.

**Act when:** `gh api repos/actions/deploy-pages/releases` shows a release after v5.0.1. Then move to it, and check the
deploy log for the warning.

## Each test file builds its own jsdom

Vitest's summary hints that jsdom is created once per test file (148 times, about 40% of the time it tracks). One per
worker, with `pool: "vmThreads"` (each file still isolated), could save much of that. It's speed only: the tests are
right as they are (005.02.00).

**Act when:** the unit suite takes over a minute on a developer's machine, or CI's test step becomes the slowest. Then
try `vmThreads`, and compare the suite's time and results with and without it.

## Debug recordings with the screen drift on an overloaded machine

With `recordingScreen` on, a debug recording runs two `MediaRecorder` encoders beside the vision model. On a machine
that can't keep up (seen with 4 browser-test workers at once on a MacBook), the camera video falls behind the
recorded frames by up to 5 s over a few seconds' recording, and ends before the last frames. So the replay draws
frames over the wrong pictures towards the end. Capping the screen at 10 fps didn't help. The camera alone stays
in step (recordings.spec's timing test), as does one game on one machine (005.02.04, stage 9).

**Act when:** a recording from a real session shows its overlay out of step with the video, or its last frames
missing. Then time frames from the video itself, eg. paint a time code into the screen recording's first frame and
record each frame's encoder time, or record the screen only on request when the camera's frame rate is low.

## minimatch advisories through TypeDoc, accepted

`npm audit` reports 2 moderate advisories in `minimatch` 10.2.6, which `typedoc` 0.28.20 (the latest) depends on:
GHSA-g3hv-75wg-m249 (denial of service from crafted glob patterns) and GHSA-c859-jr93-m5j4 (`escape()` output). Both
are fixed only in 11.0.8, and an override to `^11.0.8` breaks the docs build (`mini.matchOne is not a function`: 11
removed it). Accepted: TypeDoc only builds the API docs, as a dev dependency, from glob patterns in this repo's own
config, so no outside input reaches it. CI's audit fails only at high severity, and aislop reports it as a dev-only
notice, so both pass (005.02.04, stage 11).

**Act when:** `typedoc` releases a version on `minimatch` 11 (`npm view typedoc dependencies`), a patched 10.x is
published, or monthly. Then upgrade it, check `npm audit` is clean and `npm run docs:api` builds.

## Browser tests can't replay a random failure

The games' random choices (a shape's rail and position, a spin-away's direction, static, weather) all come from
`Math.random`, so each browser-test run plays differently. That variety found real test flaws in 005.02.04 (a ring
leaving by a side, two shapes hit at once), but a failure that depends on one roll can't be repeated to debug it. The
fixture could replace `Math.random` with a generator seeded fresh for each test, show the seed in the test's results,
and take `TEST_SEED` to replay one: the variety stays, and every failure becomes repeatable.

**Act when:** a browser test fails in a way that looks random and can't be reproduced within a few repeats
(`--repeat-each`). Then add the seeded `Math.random` to `tests/browser/fixtures/test.ts` and note it in
`docs/dev-overview.md`.

## A replay's video blob wasn't found once on CI

In one CI run (50826534522, attempt 1), the replay test's camera video failed to load from its first request, twice,
with `net::ERR_FILE_NOT_FOUND` on its blob URL, so it never found its length. Nothing in the app revoked the URL, and
the test passed in every other CI run and in a 3-times local soak. A possible cause is Chromium storing a large blob
on disk when memory is short, on the runner. Not confirmed.

**Act when:** it fails that way again. Then check the runner's free memory and disk in that job, and try keeping the
video in memory (eg. a `MediaSource`, or a smaller recording in the test).

## The quality gate runs every check after one has failed

`dev-qual/scripts/check.sh` runs every check and reports them all at the end, so a format or markdown error is only
reported after the unit tests, and with `--comprehensive`, after the whole browser suite (about 10 minutes). Its order
today is format, lint, typecheck, baseline, build, unit tests, then shellcheck, actionlint, markdownlint and aislop, then
every suite and the audit: the static checks after the unit tests should come before them. A fail-fast mode would stop
at the first failing check, with the order cheapest first: static checks (format, lint, types, shellcheck, actionlint,
markdownlint, aislop), then the build, unit tests, and the slower suites.

**Act when:** a run of the gate, the pre-push hook or `--comprehensive` spends minutes on tests after an earlier check
has already failed. Then add the mode and reorder the checks in dev-qual (the submodule, so upstream), and use it in
the pre-push hook and in CI's gate.

## Caricatures' legs keep still

A caricature's legs don't move as it slides. Since 006.03.03 the head and arms rest while its sound is quiet, but how
loud it is beyond that doesn't change how they move.

**Act when:** a prompt asks for walking legs, or for motion that grows with the sound's loudness.
