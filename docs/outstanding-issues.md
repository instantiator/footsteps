# Outstanding issues

Deferred work, each with the condition that says when to act on it.

**Open issues: 63** (each `##` heading below is one issue; update this count whenever an issue is added or removed).

## TypeScript 7 upgrade blocked by typescript-eslint

TypeScript 7.0.2 is the latest release, but typescript-eslint 8.74.0 (latest, checked 2026-11-30) still accepts `typescript >=4.8.4 <6.1.0`, so the project is on TypeScript 6.0.3.

**Act when:** `npm view typescript-eslint peerDependencies.typescript` accepts 7.x. Then bump `typescript` and run `dev-qual/scripts/check.sh` with a clean cache (`rm -rf node_modules/.tmp`).

## Camera mode is not proven on a physical camera

The Playwright suite runs the real vision pipeline, but against a fake canvas stream and photos. It does
not prove that a real webcam works, that a real player is segmented accurately, or that the camera
permission and preview behave the same in every browser. The manual script in
[`docs/testing/manual-testing.md`](testing/manual-testing.md) covers those checks.

**Act when:** a game ships with camera mode on, or a tester reports the silhouette or interactions
behaving differently from the fake-camera suite. Run the manual script on at least two machines, with
different lighting and a second player, and record the results. Include the vision defaults chosen in
ADRs 0004 and 0005 (BodyPix MobileNetV1, frames 960 wide, 3 refinement steps, WebGPU, in a worker): check the debug readout shows 2 hands and 2 feet per
full-length player at 10 fps or more, and compare `?visionModel=movenet` in the same room. Play the rules demo by
camera too ([the rules demo](testing/manual-testing.md#the-rules-demo) checklist): its covering check and
selector-based targets are only tested with synthetic frames, and camera play of the demo only through its rules. Check
the camera feedback work too ([ADRs 0007](ADRs/0007-camera-flicker.md) and [0008](ADRs/0008-jump-detection.md)):

- standing still doesn't flicker, walking leaves no trail, and a player who walks out of the picture fades within
  about a second;
- the edges look soft rather than jagged;
- hops on the spot and between two elements fire `jump`, `jump-from` and `jump-onto` for a child and an adult;
- stepping back and forth fires nothing.

Tune the `VITE_JUMP_*` and `VITE_CAMERA_HOLD_MS` / `VITE_CAMERA_FADE_MS` defaults from what you see, as they are estimates.

Run [the floor and 2.5D scenes](testing/manual-testing.md#the-floor-and-25d-scenes) checklist too: the default
corners are calculated for an assumed camera, not measured, and whether a calibrated floor lines up, keeps feet green
at every edge and fits a small floor without cutting anything off can only be seen in a real room.

## Tracking from behind is not proven on a real camera

The game is built for a camera behind the player, but this has only been tested with photos, and only one is from
behind. It placed no feet, so head and foot interactions and jumps, which use the model's points, may fail from behind.
The depth settings are estimates, and `cameraFillGaps`'s stray copies are only reproduced with synthetic frames. Their
likely cause hasn't been confirmed on real footage.

**Act when:** before a game ships with a camera behind the player. Run [From behind](testing/manual-testing.md#from-behind)
and record the results in [ADR 0010](ADRs/0010-player-tracking-from-behind.md). If feet or heads are found in fewer than
about 9 frames in 10, compare the other models, then consider the options that ADR lists. Tune `cameraDepthWindowMs` and
`cameraDepthDeadband` from what you see.

## Only challenge foregrounds can be sorted by depth

Overview and stage foregrounds always stay behind the player, because they must stay beneath challenge backgrounds.

**Act when:** a game needs a player to pass behind something on an overview or a stage's shared scene. Sort those
layers with the players while no challenge is showing.

## Gap filling is off by default

`VITE_CAMERA_FILL_GAPS` fills parts of a player the model missed for one frame. It is off because it can smear fast
limbs, and it hasn't been seen on a real camera.

**Act when:** players report limbs (often legs) flickering while the rest of them is steady. Then try
`?cameraFillGaps=true` in the same room, and make it the default if limbs stop flickering without visible smears.

## Browser suite needs a GPU, and the network for other models

The default BodyPix model is bundled with the app, so the browser suite's camera tests need no download, but the vision
bench's other models (MoveNet, MediaPipe) load from Google's storage, and headless Chromium needs the GPU to track fast
enough; the config enables Metal and WebGPU on macOS. The suite is therefore local only.

**Act when:** the suite should run in CI. Then add a CI job with a GPU, or a longer timeout and a smaller set of specs.

## Head box is approximate for MediaPipe and MoveNet

Those models give ears and eyes, not the head's outline, so the head's top and bottom come from typical
proportions (`PoseGeometry.ts`), not the mask.

**Act when:** a game uses `head` interactions with `mediapipe` or `movenet`, and they fire in the wrong place.
Then measure the head's extent from the mask above the shoulders.

## Player effects are unproven on a real camera

The automated browser tests use one photo at a time, so can't show two people crossing, a person really walking out of shot, or how a filter on a player's canvas feels. See [Player effects](testing/manual-testing.md#player-effects).

**Act when:** before a game ships that uses player effects. Run those checks; if crossing players swap often enough to spoil a game, or stuttering shows, revisit tracking by appearance, or the filter.

## A stranger can inherit a removed player's note

A new person appearing near where a removed player was lost inherits their removal, so someone walking through that place can drop out of play ([player tracking](player-tracking.md#limits)).

**Act when:** a tester hits this in play. Then limit how long a note lasts, or how close counts, by what they were doing.

## Near rules scan the mask each frame

Each near rule looks at the circle around its element, for each player, every frame. The bench shows no cost with one rule and one person.

**Act when:** the bench's `monitor-ms` is over 2 ms with near rules in a game. Then share the scan between rules, or do it at a lower resolution. Sharing only pays off with many near rules and players; [prompt 988](prompts/988.00.00.prompt%20-%20body%20segmentation%20improvements.md) watches `monitor-ms` while it changes the vision pipeline.

## Covering is sampled at one point per body part

A hand (or foot, or head) only counts on an element where that element is on top. That is tested at one point: the
middle of where the hand overlaps the element (one `elementFromPoint` per body part, `visibility` in
`PlayerMonitor.ts`). If the element is mostly hidden behind another, that point can land on the hidden part, so a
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

## Camera scenes in dialogs aren't tested

No game has a camera in a dialog scene. Camera interactions map elements through the camera canvas's rectangle on
screen (`maskRectForElement`), which a 2.5D crop only moves and enlarges, so dialogs should work as templates do.

**Act when:** a game puts a camera interaction in a dialog scene. Add a browser check that a hand on a dialog's
element fires in a 2.5D scene.

## Floor placement's sorting isn't proven on a real camera

Camera sessions 1 and 2 (`docs/testing/sessions/`) proved on a real camera that positions follow a player across the
floor, tuned `cameraDepthDeadband` and the depth window, and that items with thickness (the demo's doors) count only a
player standing near them. Not yet watched: whether players sort in front of and behind items without flicker. The
checks are in [Floor-placed items, on a real camera](testing/manual-testing.md#floor-placed-items-on-a-real-camera).

**Act when:** a game sorts players among several items at different depths. Walk between them and watch the sorting.

## Floor surfaces aren't checked against a real floor

Camera session 2 played the demo's floors, tiles, pits and bridge on a real, recalibrated floor seen at an angle, and
standing on them worked. Not yet checked closely: that surfaces line up with the real floor's edges on screens of
other shapes. The checks are in [Floor surfaces, on a real
camera](testing/manual-testing.md#floor-surfaces-on-a-real-camera).

**Act when:** a game is played on a screen that isn't 16:9. Run the checks there.

## Large surface boxes are drawn at a smaller scale

The engine caps a box it sizes at 4096 pixels across or down (`MAX_BOX_PIXELS` in `FloorSurfacePlacement.ts`), and
draws a larger surface at a smaller scale, given by `--floor-unit`. The floor background always hits the cap, as it
reaches back to the horizon, so its texture is drawn at about a pixel a floor unit and magnified near the camera. The
browser rasterises it at screen resolution, so it looked sharp in testing, but a detailed texture could blur.

**Act when:** a floor background's texture looks blurred near the front of the screen. Then draw the floor background
in two parts, a near one at the floor's scale and a far one at a smaller scale.

## 2.5D challenges side by side share one scene box

In a 2.5D scene, each layer's grid of challenges is the scene box, so two challenges shown side by side each get half
of it, and their `backgroundStyle` only fills their half. Their surfaces still reach the screen's edges. Nanny's Magic
Trifle's stage 3 shows two dialogs this way, which is fine as they have no floor.

**Act when:** a game shows two 2.5D challenges side by side that each want their own floor or background across the
screen.

## Floor items inside a transformed wrapper are misplaced

Placement reads an item's layout position from `offsetLeft`/`offsetTop`, which ignore transforms, so a wrapper with its
own `transform` (or `translate`, `scale`) throws its floor items off. No game does this.

**Act when:** a game puts floor items inside a transformed wrapper. Measure the item through its wrapper instead, for
example by placing it relative to its offset parent's on-screen box.

## Floor placement checks every item every frame

`useFloorPlacement` visits every `[data-floor-y]` item and floor surface on each animation frame in a 2.5D scene,
reading its layout and writing only what changed. It is O(items), and the games have a few dozen at most.

**Act when:** profiling shows placement taking more than about 1 ms a frame, or a scene has more than about 50 floor
items. Then place on resize, scene change and template mutation instead.

## Spectators still cost inference

The model segments the whole frame, so spectators cost as much to find as players; the loop only skips filling their
gaps and drawing them when hidden. Cropping the model's input to the floor would cut inference, but would lose
spectators, and with them their numbers and `resetOnReturn`.

**Act when:** inference on a real camera stays over about 50 ms a frame with spectators in shot, or a game wants a
room full of watchers. Then crop to the floor plus a band around it, and keep notes for those who leave the crop.

## Jump and duck's thresholds aren't proven on a real camera

Jump and duck counts a hit as `body-enter` on a snowball (threshold 0.1) or `head-enter` on a bat (0.3), with the
snowballs at 82% of the scene's height and the bats at 22%. These are first guesses from the photos the browser suite
uses; it plays the game by mouse.

**Act when:** the first real-camera session. Note whether jumps clear the snowballs and ducks clear the bats (see
[Landing, progress, and keep-awake](testing/manual-testing.md#landing-progress-and-keep-awake)), and tune the
thresholds, the lanes' heights and the obstacles' sizes.

## Jump and duck's first obstacles missed by a still mouse: not reproduced

Manual testing (003.00.00) found the first two snowballs and the first two bats passing under a still mouse without
costing a life. The browser suite couldn't reproduce this, with the pointer parked in a lane before the run or moving
in it (`tests/browser/jump-and-duck.spec.ts`). It did find that one obstacle could cost several lives, as a pointer
crossed its edge or the bat's notched outline more than once. Obstacles now pop on a hit, so each costs one life at
most.

**Act when:** the next manual session. Play a run with a still mouse and note whether the first obstacles still pass
without a hit, and whether the camera was on, the game full screen, or the mouse untouched since the stage opened.

## Overview and stage dialogs sit behind players

A dialog or scroll draws its image and text together in its scene's foreground (prompt 002.03.10). For a challenge
that puts it in front of every player, but an overview's or stage's foreground is still beneath the camera silhouette.
No game has one.

**Act when:** a game puts a dialog or scroll in an overview or stage scene with the camera on. Then raise that
layer above the depth stack while it shows a dialog, or give dialogs a layer of their own above it.

## Camera players can't use dialogs

Dialogs and scrolls are for the mouse: their pages turn with buttons, and some ask for typed answers.

**Act when:** prompt [994 (virtual pointer mode)](prompts/994.00.00.prompt%20-%20virtual%20pointer%20mode.md) is
planned.

## Sample pictures aren't checked against the engine

The [sample elements](tutorials/sample-elements.md) are pictures taken in the scene renderer
(`tests/browser/sample-screenshots.spec.ts`), which only runs with `CAPTURE_SAMPLES=1`. Nothing notices when the
engine starts drawing a surface differently, so the pictures can go stale. The samples' HTML is checked: the
validator finds nothing wrong with any of them, and the docs quote them exactly.

**Act when:** `FloorSurfaces.ts`, `FloorSurfacePlacement.ts` or `FloorPlacement.ts` change how something is drawn, or
a sample changes. Then run `CAPTURE_SAMPLES=1 scripts/run-browser-tests.sh sample-screenshots` and look at the
pictures.

## The scene renderer shows how a scene looks, not how it plays

The [scene renderer](dev-overview.md#scene-renderer) takes a scene's HTML and CSS only, so rules, state and effects can't be
tried in it. It uses the floor saved for the chosen camera, or the default floor if there is none, so a calibrated
browser shows a different floor from the docs' pictures.

**Act when:** game authors ask to try rules in it, or are confused by a floor that differs from the pictures. Then
add a box for the component's JSON (its `rules` and `initialState`), or a "default floor" switch.

## A stopped `player-static` doesn't end its action

A named or grouped effect ends as it first finishes or is cut short on one of its elements or players. Stopping an indefinite `player-static` fades it out without telling the action, so a series waiting on it waits until its scene ends. The first player to finish also ends an effect on several players, as they start together and last as long.

**Act when:** a game puts an indefinite `player-static` in a series and stops it, or plays a player effect whose players finish at different times. Then report the static's stop as an end, and count each chosen player's end.

## A reward's end is capped at 2.5 s

partycles doesn't always resolve a burst's promise (it pauses while the page is hidden, and in headless Chromium it never resolved), so a named or grouped `reward` ends at `REWARD_END_MS` (2500 ms, `src/components/core/Game.tsx`) if its burst hasn't finished first.

**Act when:** a game waits on a reward whose burst clearly lasts longer or shorter than 2.5 s. Then tune `REWARD_END_MS`, or end on partycles' own completion once it reports it reliably.

## Dialogs and scrolls don't hit-test a still pointer

Template scenes with `mouse-enter` or `mouse-exit` rules hit-test the resting pointer each frame, so elements moving under it enter and leave it. Dialog and scroll scenes don't, and rely on the browser's events.

**Act when:** a dialog or scroll has moving targets with mouse rules. Then pass `watchPointer` through `GameSceneDialogComponent` and `GameSceneScrollComponent` as `GameSceneComponent` does for templates.

## Raised events carry no data

`raise` passes the raising rule's `event` but no values of its own; shared values go through state.

**Act when:** a game needs a raised event to carry a value its listeners can't read from state (eg. from another scene's state). Then add `data` expressions to `raise`, worked out as it fires, as `event.data`.

## Scenes that spawn skip the unmatched-selector warning

A copy's classes can depend on Handlebars branches its template hasn't rendered yet (Jump and duck's `.jd-bat`), so a scene with a `spawn` skips the "matches nothing" check for its targets, checking only each `spawn` and `into`. A typo in such a scene's targets goes unwarned.

**Act when:** a typo in a spawning scene's target goes unnoticed. Then check its targets against every branch of its templates' markup.

## The setup planner is not checked against a real room

The [setup planner](camera-mode.md#planning-the-space) is tested against its own geometry, and against the default
floor's derivation, but nobody has yet set a camera up from its recommendation and calibrated the result. Its
assumptions (a 10% edge inset, 0.1 m headroom, the floor's size limits, a 35° tilt limit) are reasoned, not measured.

**Act when:** someone sets up from the planner. Then calibrate, walk the floor's corners, and compare the calibrated
corners with where the planner said the floor's edges would fall in the picture. Tune the assumptions' defaults if
feet or heads leave the picture, or if the floor could have been larger.

## The setup planner forgets its values

The planner's values reset whenever the page is reloaded.

**Act when:** a user asks for their values to be kept. Then save them in `localStorage`, as the camera choice is.

## The setup planner's screen view shows the whole picture

The planner's screen view shows the camera's whole picture, unmirrored, as a 2D scene does. A 2.5D scene crops it to
the floor's width and mirroring flips it, so the view is only a guide to what a 2.5D game shows.

**Act when:** someone is misled by the difference. Then crop the view to the scene box (`FloorGeometry.ts`) for a
2.5D game, and add a mirror setting.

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

## Three demo stages aren't proven on a real camera

Camera session 2 proved the bridge and the rings on a real camera. Still owed:

- **Balloons:** hands pop them.
- **Effects:** the floating items, now at waist height, are within reach of a hand from anywhere on the floor.
- **Overview:** a hand over a candle's tip lights it.

**Act when:** the next real-camera session. Follow the rules demo checklist in [manual testing](testing/manual-testing.md).

## The test game's title background points at a missing path

`public/test-repository.json` gives the test game's title `backgroundImage: url('/samples/test-game/lava-cave-01.jpeg')`.
The image is at `public/games/test-game/lava-cave-01.jpeg`, and nothing serves `/samples/`. Its licence is unchecked,
which is why the bridge stage draws its cavern with gradients instead.

**Act when:** the test game's title is next looked at. Then point the path at `games/test-game/`, or drop the image
if its licence can't be confirmed.

## Debug recordings are unproven in Safari

Camera session 1 (2026-11-23) made seven recordings on a real webcam in Chrome: each video played, and its frames
matched it well enough to build a test fixture from (`docs/testing/sessions/2026-11-23-camera-session-1.report.md`). Nothing
yet shows that Safari's MP4 recording and download work.

**Act when:** the game is next played in Safari. Record 10 s in `?debug=true`, download it, and check the video plays
and `recording.json` lists frames with players.

## Recordings can't replay the game's decisions exactly

A recorded frame's `videoMs` finds the picture the model was given to within about a frame, not always exactly, so a
replay may see a neighbouring frame and decide differently.

**Act when:** a replay test (eg. 993's bench) needs to reproduce a decision exactly, or misses one because of it. Then
also save each model input frame (eg. as a JPEG in the zip, or a second video of only those frames, one per frame).

## The scene renderer has no recorder

`RecorderProvider` wraps only the game page, so the scene renderer's HUD shows no Record button.

**Act when:** someone needs to record from the scene renderer. Wrap its `Game` in `RecorderProvider` too.

## The camera-off scene test fails now and then

`camera.spec.ts`'s "stops the camera on a camera-off scene, and reacquires it on return" failed once in five runs of
the camera, floor and recordings specs together (2026-11-23), and passed alone three times out of three. Its error
wasn't kept. It clicks the floating title and stage links with `force: true`, which may land before they're ready.

**Act when:** it fails again. Keep the run's `test-results/` and read its error context before changing the test.

## TypeDoc carries a dev-only minimatch advisory

`npm audit` reports one moderate advisory ([GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249)):
`typedoc` 0.28.20 (the latest) needs `minimatch` 10, and every 10.x release is affected. An override to 11 breaks
TypeDoc (`mini.matchOne is not a function`). TypeDoc only builds the API docs, from our own globs, and isn't in the app.
aislop reports it as a dev-only notice and passes. The other advisories (eslint, typescript-eslint, markdownlint-cli,
and `glob` through `typescript-json-schema`) were cleared in 004.01.01.

**Act when:** a TypeDoc release accepts `minimatch` 11, or a patched 10.x is published. Then update it and check
`npm audit` reports 0.

## Camera session 2's fixes aren't checked on a real camera

003.03.07 built session 2's fixes (G3–G14), tested with the fake camera, the mouse and unit tests, and one measured
on a real recording (the hand at the top edge in R2b). None has been seen on a real camera: hands dropped at the
edge of an enlarged floor, the stage links' hold, the Near post's mat, the deeper mats and landing, the readouts
in the corner, the countdown from across the room, the rules on the replay timeline, falls into a pit and onto
lava, the doors standing in the floor's perspective, and player size set on the calibration page.

**Act when:** camera session 3 is planned; give each a step.

## A fall's clip follows the camera's feet, not the drawn player's

With `playerScale` or `motionGain` other than 1, a player is drawn somewhere other than where the camera sees them,
but a fall shrinks and clips them about the camera's feet and the drawn position's floor line.

**Act when:** player size or motion gain is used in a game with falls, and the clip shows in the wrong place.

## The bridge's landing is near bridge section 3

Deepening the landing to 0.5 m mats (`60 0 100 32`) leaves its corner about 8 floor units (0.16 m on the default
floor) from bridge section 3, down from 16. Only the lava's 2 s hold stands in the way of a step across.

**Act when:** a tester skips bridge sections 4 and 5 by stepping across. Move the landing's left edge right, or
section 3 forward.

## The scale spike is kept, but not finished

Player size and motion gain are 1 by default, and set per camera on the calibration page; person-sized items marked
`data-floor-player-sized` shrink with the player. Session 2 found `motionGain` jerky, and that it places players past
the floor's edges. Smoothing between the depth follower's steps, and keeping the placed position on the floor, are in
[prompt 979](prompts/979.00.00.prompt%20-%20scale%20spike%20smoothing%20and%20edges.md).

**Act when:** a game wants motion gain, or the next camera session: try player size alone first.

## Videos and transitions are unproven on real browsers and a real camera

004.00.01's videos, caching and transitions pass jsdom and Playwright's Chromium, which can't decode H.264 (the
browser test plays a WebM instead) and has no camera. Still to check by hand: Safari shows the NPC's HEVC
transparency and draws a video in 3D perspective without flicker; a video with sound plays once the landing page
was clicked; each transition looks right with real players, including `includePlayers: false`, which lifts the
players over the cover and so loses their depth sorting against foreground items while it runs; and the rules
demo's Videos stage plays as intended (the view screen with two players, the NPC's mat from in front and behind).

**Act when:** camera session 3, or before a game ships video. Add the Videos stage to the session's instructions.

## No mask at playback for browsers without transparent video

A transparent video needs WebM VP9 (Chrome, Edge, Firefox) or HEVC with alpha (Safari), and HEVC with alpha can only
be encoded on macOS (`scripts/video-alpha.sh` skips it elsewhere, so Safari shows the poster). A "stacked alpha" video
(colour above, matte below) drawn through a canvas would work everywhere from one H.264 file, at a per-frame cost.

**Act when:** a target browser shows neither format, or an author without a Mac needs Safari. Add a stacked-alpha
mode to `scripts/video-alpha.sh` and a canvas-drawn video element.

## Video actions can't target the element a rule fired for

`play`, `pause`, `resume` and `seek` take a CSS selector; `"event"` isn't resolved for them, as it is for effects.

**Act when:** a rule needs to play whichever of several videos a player touched. Resolve `"event"` as
`resolveEventTarget` does for effects, and allow it in the compile check.

## Resources without a checksum stay in memory all session

A listed resource without a `sha256` is held as a blob in memory until the game closes, as there is no disk copy to
read back. `unload` lets it go.

**Act when:** a game lists large files without checksums and memory use shows in a session. Give them checksums
(`npm run checksums`), or release memory-only blobs as their scenes close.

## A scene change polls for its resources

A scene change waiting for its required resources checks every 100 ms (`useSceneTransition.ts`), rather than being
told when they arrive.

**Act when:** the wait visibly lags a download's end. Have `useSceneResources` resolve a promise the transition
awaits.

## Two browser tests fail now and then under load

`rules.spec.ts`'s "at 0 the ring goes and the score shows large, then the stage completes after 10 s" failed twice in
the full browser run of 2026-11-30 (the final score showed 2, not 1), and passed three times out of three alone. Its
timing depends on the ring's 30 s countdown, which a loaded machine stretches. `recordings.spec.ts`'s "records the game's screen beside the camera
with recordingScreen on, and replays both" failed once in the comprehensive run of 2026-12-01 and passed on its retry.

**Act when:** either fails again. Keep the run's `test-results/` and read its error context before changing the test.

## The validator doesn't run the rule compile

The load-time checks in `GameRuleCompile.ts` (rules, expressions, and since 004.01.01 at most one camera challenge per
chunk) run when a game loads, and over the local repository in `GameEffectCompile.test.ts`, but not in
`validate-game.sh`: the compile's imports have no `.ts` extensions, which the validator's plain-Node scripts need.
A game outside this repository finds out only when it loads.

**Act when:** [prompt 983](prompts/983.00.00.prompt%20-%20template%20validation%20and%20schema.md) is planned, or a
game outside this repository is validated. Then make the compile importable by the validator, and run it there.

## The game data's loading context is provided but never read

`GameDataProvider` provides `GameDataLoadingContext`, but since its only reader, `useGameLoadingData`, was found unused
by Knip and removed (004.01.01), nothing reads it.

**Act when:** `GameDataProvider` is next changed. Then remove the context, or use it for a loading indicator.

## Device notices and resuming after sleep are unproven on real devices

004.01.01's wake-lock notice, the camera reopening after the device sleeps, the landing page's offline warning and the
iPhone fullscreen fallback are tested in jsdom and headless Chromium only. The vision model reloads with the new
stream, but a WebGPU device lost during sleep hasn't been seen.

**Act when:** the next session on a phone or tablet, or a laptop that sleeps mid-game. Run the checks in
[Landing, progress, and keep-awake](testing/manual-testing.md#landing-progress-and-keep-awake).
