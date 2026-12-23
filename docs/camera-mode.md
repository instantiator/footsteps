# Camera mode

Camera mode makes the player the game's character. A body-segmentation model cuts them out of the
webcam picture and layers their silhouette into the game's scenes, so they move through the artwork
as they move in front of the camera.

It is optional. A game can switch it on for the whole game, and any scene can override it. It is built for a
camera behind and a little above the player, with the screen in front, and also works with one facing them.

## Switching it on

Camera mode is the `camera` [avatar mode](game-data.md#scene-and-avatar-modes). For a whole game, set it in the
game's modules:

```json
"modules": {
  "avatar": { "mode": "camera", "fallback": "mouse", "preview": true }
}
```

| `avatar`                                  | Camera mode | Starting the game                                                     |
| ----------------------------------------- | ----------- | --------------------------------------------------------------------- |
| `{ "mode": "camera", "fallback": "..." }` | on          | The landing page offers the camera, but the game can start without it |
| `{ "mode": "camera" }`                    | on          | The game can't start until the camera permission is granted           |
| `{ "mode": "mouse" }` or `"mouse-feet"`   | off         | The camera isn't mentioned, unless another scene uses it              |

`preview` is optional and defaults to `true`. Set it to `false` to run the camera without showing the
small webcam preview.

Any scene (overview, stage `shared`, challenge or reset scene) can override the mode or the preview:

```json
"avatar": { "mode": "mouse" }
```

A scene that sets `mode` takes its `fallback` with it, rather than inheriting a broader one. `preview` inherits on
its own. They resolve most specific first:

1. The strongest mode any active challenge sets (`camera`, then `mouse-feet`, then `mouse`) wins. For the preview,
   any active challenge turning it on wins, then any turning it off.
2. Otherwise, the open stage's `shared` scene decides.
3. Otherwise, the overview scene decides.
4. Otherwise, the game's `modules.avatar` decides.
5. Otherwise, the mode is `mouse` and the preview is on.

The preview is always off unless the mode is `camera`. The code is `resolveAvatarMode` in
`src/components/core/logic/AvatarModeUtils.ts`.

## Mouse-feet

`mouse-feet` plays the camera's foot and jump rules with a pointer, so a scene built for walking and jumping works
without a camera, as a stand-in while designing, or as a camera mode's `fallback`. The pointer is player 1's feet:

- **The feet** are drawn at the pointer: a footprint `avatar.feet.size` floor units across (6 by default), lying
  flat on a 2.5D scene's floor, so it shrinks and flattens towards the back and passes behind what stands in front of
  it; or a circle `size`% of the screen's width across in a 2D scene. `avatar.feet` sets its colour or an image
  ([game data](game-data.md#scene-and-avatar-modes)).
- **Moving** onto an element fires `foot-enter` and `any-enter` (after the rule's `holdMs`), and moving off it fires
  `foot-exit` and `any-exit`. The feet are on an element when at least the rule's `threshold` of the footprint is
  over it, measured at 21 points across it: by default, all of it. An element drawn over another covers it, unless
  the rule sets `includeCovered`; as for a camera foot, that is checked once, at the middle of the points over it, so
  a post drawn over the footprint's edge doesn't take the feet off the mat behind it.
- **A drag** from A to B is a jump that takes off from whatever is under A and lands on whatever is under B. Taking
  off leaves everything, and landing fires `jump-from` for A, `jump-onto` for B, and `jump` for an element under both
  (and for a `jump` rule with no target), then enters B. The browser's click at the end of a drag is dropped. Mid-jump
  the feet are drawn lifted over a shadow, following the pointer; player 1's position stays where they took off until
  they land.
- **A press and release** that moves no more than 8 pixels (`DRAG_PX`) is still a `click`.
- Leaving the game viewport leaves everything. As with the camera, what comes under feet that aren't moving is entered
  then: a scene starting, resetting or being revealed beneath them, or an element moving under them (eg. an obstacle
  sliding along), and what moves out from under them is left. The feet stand again on each animation frame.

Hand, head, body and near interactions never fire in `mouse-feet`, and nor do effects that act on players: the feet
aren't a player the effects can find. Mouse
interactions (`click`, `mouse-enter`, `mouse-exit`) work as usual.

### A still pointer and moving things

The browser reports the mouse entering and leaving elements as the pointer moves, but not reliably as elements move
under a pointer that is still: Chrome only reports each element's first pass. So while a template scene has
`mouse-enter` or `mouse-exit` rules, it hit-tests the pointer's last position on each animation frame, and enters
and leaves elements as a real move would. The browser's own events and the frame's hit-test share one record of
what is under the pointer, so neither fires twice, and a frame where nothing has changed fires nothing. In Jump and
duck, a pointer resting in a lane loses a life to every obstacle that passes, as a player standing there would.
Dialog and scroll scenes don't hit-test each frame. The code is `MouseFeet` and `useMouseFeet` in
`src/components/core/layout/MouseFeetHook.ts`. The rules demo's floor stages fall back to it without a camera: in "Bridge across lava", the player moves the mouse along a bridge over lava, each section falling behind them.

## Permission

A game's landing page scans the game data, reset scenes included. If anything uses the camera, it asks the browser
for the permission and shows a Grant button until it is granted. If anything requires the camera, New game and
Continue stay disabled until then. See [Playing a game](game-play.md#permissions) for the full flow.

A direct visit to `/game/:id/play` repeats the check for a required camera, and returns to the landing page when the
permission is anything but granted. A grant made on the landing page in the same tab counts, even
when the browser cannot report it. If the camera still fails to start in play (for example because
another app is using it, or an optional camera was refused), the game carries on in the scene's `fallback` mode,
or by clicks if it has none.

## Choosing a camera

The landing page's **Camera configuration** panel has a dropdown of the cameras the browser lists, with a mark on the
current choice, a configuration dropdown, a "Mirror picture" checkbox, and a live preview. The camera opens only once
the permission is granted, and browsers only name the cameras after that, so before a grant the dropdown offers just
the system default. For a game whose camera is optional, it also offers **Play without the camera**. The choice is
saved in `localStorage`, and only the browser ever sees it.

- **System default** is the first choice, and the starting one. It follows the system: the landing page checks when
  the cameras change and when the page regains focus. Browsers don't name a default camera, so a new first camera in
  the list counts as a new default.
- **A chosen camera** stays chosen. If it is unplugged, the landing page goes back to the system default.
- **In play**, the game reads the choice once. It doesn't follow any changes: to change camera, return to the landing
  page. If the chosen camera has gone by then, the game uses the system default.

- **A configuration** is a picture size to open the camera at. A camera in [known webcams](webcams.md) offers its
  configurations by name, such as the LifeCam HD-3000's HD (1280×720) and SD (640×480); any other camera is offered
  1280×720 and 640×480, where the browser says it can give them. The dropdown shows only when there's more than one.
  Choosing another camera goes back to the configured size (`cameraWidth` × `cameraHeight` in
  [configuration](configuration.md)). The preview, the calibration page and the game all open the camera at the
  chosen size, so they all see the same picture.

**Mirroring** is off by default, for a camera behind the player: they see themselves from behind, and step right to
move right. Turn it on for a camera facing the player, so the picture behaves like a mirror.

## The floor and 2.5D scenes

A [2.5D scene](game-data.md#scene-and-avatar-modes) is fitted to the floor the player can walk around on, so their
feet stay in view all over it. The player marks the floor once per camera configuration, and every game shares it,
because it describes the room rather than a game.

### Planning the space

Before calibrating, `/setup` ("Plan your space" under "Setup and design" on the home page, and **Plan space** on a game's landing page, which
opens it in a new tab)
recommends how big a floor to mark and where to put the camera. The user enters the room's length and width, an
optional ceiling height with the space needed above the camera, the shortest and tallest players, the space taken on
each side of the floor and behind the camera (where the screen stands), and the camera's diagonal field of view and
picture shape. If the camera has no spec sheet, measuring how much of a wall it shows from a known distance gives the
field of view instead. The room starts at 5.77 m × 4.27 m. "Known webcam" fills in the field of view and picture shape
of any camera in [known webcams](webcams.md), or of a generic webcam (65°, 4:3). The page starts with the camera the
game uses: **Plan space** names it in the query string (`/setup?camera=<label>&size=<width>x<height>`), and otherwise
the page asks the browser for its default camera, which it names only once the camera has been granted. A camera that
isn't known, at that size, starts on the generic webcam. The page shows the floor's size, the camera's distance from the floor, its height and tilt
(and where the picture's centre meets the floor), the margins left over, and an isometric drawing of the result. Every
value and assumption has − and + buttons, so the effect of a change can be watched. The values, assumptions and
webcam are kept in the browser as they change, and the page starts with them on the next visit, unless **Plan space**
names the game's camera.

The page is laid out like the landing page, in panels: a title, then inputs on the left in collapsible groups ("Your
space", open, with the room, the webcam and the players; "Space around the floor", "Camera details and field-of-view
check" and "Assumptions", closed) beside the results, drawing and screen view on the right, and two explainers along the
bottom. "Getting the most from your space" gives plain advice (choose the biggest rectangle first, then the camera's
height and distance, with a worked example from the planner's defaults); "How it works" describes the calculation.

Below the drawing, a wireframe shows what the screen will show: the camera's picture of the room's floor, walls and
ceiling edges, with the game floor shaded, the tallest player at its front and back, and the picture's edge kept clear
for tracking dashed. The picture is fitted to a screen whose size is one of the assumptions, by default a 55-inch
16:9 television's picture (1.22 m × 0.68 m, as on the Samsung Frame 55"). A switch shows it as a 2D game does, the
camera's whole picture, unmirrored; or as a 2.5D game does, cropped to the floor's width and depth and filling the
scene box, mirrored when the game's camera choice is. The planner keeps the switch's setting with its values.

The recommendation is the largest floor that:

- fits in the picture, with 10% of it kept clear at each edge, where tracking is weakest;
- shows the tallest player head to toe, with space above their head, at both its front and its back;
- stays within a multiple of the players' heights (at most 2.5× the shortest), so no one looks tiny on it. Below 0.8×
  the tallest, the page warns that players will be large for the floor.

It scans camera heights from just above the tallest head up to the highest allowed (3 m, lowered by any ceiling), and
recommends the lowest one that gives the largest floor. The tilt never passes 35°. Angles are converted to slopes once
on the way in and back to degrees on the way out; every step in between is arithmetic and square roots. The steps are
in `src/components/setup/SetupCalculations.ts` and the plan, `docs/prompts/002.04.01.plan - calculations.md`.

**Check it in the room.** Before calibrating, stand at the back of the floor with both arms raised: the camera should
see the whole player, head and hands included, and their feet at the front too. A camera tilted down to fit the floor
can cut off the head at the back, and BodyPix, which finds people from their pose, then loses a player who raises their
arms there ([camera session 2](testing/sessions/2026-11-28-camera-session-2.report.md), G1). Raise or move the camera
back rather than tilting it further.

The recommendation is not a calibration: the [default floor](#the-default-floor) stays the same until the player
calibrates. As a check against the default floor: with a 65° 4:3 webcam (the default floor's), a 2 m camera, no picture edge kept clear and
a tallest player of 1.8 m, the planner puts the front edge about 2.1 m away at a 22° tilt. The default floor's front
edge is 2.5 m away, because it keeps more of the picture's bottom clear.

### Calibrating the floor

For a game with 2.5D scenes, the landing page's camera preview outlines the chosen configuration's floor once it's
saved, and says "Not yet calibrated" over the preview until then. To the right of the preview, **Reset** saves the
[default floor](#the-default-floor) for that configuration, **Clear** forgets its floor, and **Calibrate** opens
`/game/:id/calibrate`. **Clear calibrations**, in the bar next to Plan space, forgets every configuration's floor
after asking.

The calibration page has the landing page's look: the game's title and the steps on the left, with **Plan space**
(the setup planner for this camera, in a new tab), and on the right the camera picture with the floor over it, headed
`Calibrating: <camera> · <configuration>`. An asterisk follows the heading while the corners aren't saved, which
includes the default corners an uncalibrated configuration starts on. The picture takes the height left above the
bar, so the page fits a laptop screen without scrolling; on a narrow screen the columns stack and scroll.

1. Mark a rectangle on the floor to walk around in, and drag each blue corner onto one of its corners. The page says
   the playing area must be a rectangle: the corners can make any convex shape, but floor coordinates, and the
   [person-scale](positions-sizes-units.md#person-scale) sizes, assume a rectangle. A drag that would fold it stops at
   the limit. With the keyboard, Tab moves between the corners, and the arrow keys move
   the focused one (Shift moves it further).
2. Walk to each corner. Your feet should stay green: each foot is green on the floor and red off it, and the head and
   hands are marked too.
3. Press **Save and close** when it fits: it saves the floor and goes back to the landing page.

**Floor size (optional).** Under the picture, the player can enter the floor's measured width and depth in metres. Both
or neither: half a size, or one outside 0.5–20 m, can't be saved. With a size, games can make people-sized things
life-size in this room ([person scale](positions-sizes-units.md#person-scale)); without one, the
[default floor](#the-default-floor)'s 2.6 m × 2 m is assumed. It is saved and cleared with the corners, under its own
`localStorage` key, `footsteps:floor-sizes`, by the same configuration key.

**Player scale and motion.** Below the floor size, **Player size** and **Motion gain** (both 1, life-size, by default)
draw players smaller or larger than life, and move them further than they walk: see
[drawing players smaller](#drawing-players-smaller-a-spike). They are saved with the corners under
`footsteps:player-scalings`, only when not life-size, and a URL query overrides them.

Calibration expects one person. While more are in view, it warns over the picture, the feet stop turning green or red,
and Save and close is disabled, though everyone is still marked. The bar along the bottom also has:

- **Close**, back to the landing page, after asking if the corners aren't saved;
- **Reset**, which puts the corners back to the defaults, unsaved;
- **Clear calibrations**, which forgets every configuration's floor after asking. The corners stay as they are,
  unsaved.

Corners are saved in `localStorage` per camera configuration: the camera chosen on the landing page ("System default"
is one camera) and its size, as `<camera>@<width>x<height>`. Another size may be a different crop of the camera's view,
so it has its own floor. Corners are fractions of the camera's own, unmirrored picture, so changing the mirror setting
doesn't change them. Floors saved before configurations existed were taken at an unknown size, so they are dropped,
and each configuration is calibrated afresh.

**When it's required.** A game with 2.5D scenes can't be started or continued with a granted camera until that
camera configuration's floor is saved. A direct link to `/game/:id/play` goes back to the landing page too. A game without a camera,
or a player who hasn't granted it and plays by mouse, needs no floor. A 2.5D scene without a camera uses the default
floor on a 4:3 picture.

### The default floor

Before calibration, the corners are:

| Corners | Left | Right | From top |
| ------- | ---- | ----- | -------- |
| Front   | 8%   | 92%   | 90%      |
| Back    | 25%  | 75%   | 55%      |

They are calculated, not measured, for a 4:3 webcam with a 42° vertical field of view, 2 m high and tilted down 22°.
A row of the picture at fraction _y_ from the top looks down at `22° + atan((y − 0.5) / f)`, where
`f = 0.5 / tan 21°` in picture heights:

| Row from top | Distance on the ground | Width the row covers | Floor width |
| ------------ | ---------------------- | -------------------- | ----------- |
| 90% (front)  | 2.5 m                  | 3.1 m                | 84%: 2.6 m  |
| 55% (back)   | 4.5 m                  | 5.0 m                | 50%: 2.5 m  |
| 33%          | 7.6 m                  | 8.0 m                | a third     |

So the default floor is a rectangle about 2.6 m wide and 2 m deep, from 2.5 m to 4.5 m away, with a whole body in
view at the back. The front is inset, because tracking is weakest at the picture's edges. A camera set up differently
needs calibrating: a back edge at a third of the height would be 7.6 m away.

### Fitting the view to the floor

A 2.5D scene crops the camera picture, not the scene: to the floor's width (its bounding box, as the front edge can
slant), from the top of the picture down to the floor's lowest point. That crop is the **scene box**: as large as fits
on the screen, centred, and standing on its bottom edge, so the floor spans the box's width, its lowest point sits on
the screen's bottom edge, and players at the back keep their heads in view. The game view fills the screen; the
scene's HTML lays out in the scene box, and its [surfaces](game-data.md#floor-surfaces) fill the rest. The camera
picture beyond the crop shows at the sides too, so players stepping off the floor's sides stay visible. A change
between a 2D and a 2.5D scene reshapes the view as turning the camera on does. 2D scenes show the whole picture.

The default floor on a 4:3 camera gives a scene box of about 1.24:1, a little squarer than the camera's; without a
camera, the scene box takes the same shape. All the
conversions between the camera picture, the screen and the floor (the floor's perspective transform, the crop, and
screen-to-mask rectangles) are in `src/components/camera/FloorGeometry.ts`, and nothing else does this maths beyond
`FloorSurfaces.ts`, which builds the floor surfaces on it.
Interactions still map elements through the camera canvas's rectangle on screen, which the crop only moves and
enlarges, so they work unchanged.

## What the player sees

- **Their own silhouette.** The player is cut out of the webcam picture and shown in the game. They are not a drawn
  character: everything that is not them is removed. It is flipped if the player chose to mirror the picture.
- **A small preview** in the top-right corner, flipped the same way, so they can line themselves up.
  It can be hidden with `preview: false`.
- **The game's artwork** behind them; what stands in the scene in front of them, or around them if it is
  [on the floor](#sorting-players-among-floor-items) of a 2.5D scene; and HUD-style text, dialogs and scrolls in front
  of everything.
- **The HUD** in the top corners: the menu and its pop-out on the left; full screen and Close on the right ([the HUD](game-play.md#the-hud)).

An ordinary scene change plays the new scene's [transition](videos.md#scene-transitions): by default a 2s fade
through white, covering the old scene, swapping under the cover, then uncovering the new one. It waits first, with
a loading bar, for the new scene's [required resources](videos.md#resources-and-caching). When camera mode turns on
or off, the game view instead eases between the container's shape and
the camera's over 2s; if the scene changes too, it fades out over the final second of the reshape
and back in over 1s. With `prefers-reduced-motion: reduce`, every change is immediate.

The game waits for the webcam's shape before drawing the scene layers, so the silhouette and the
artwork line up. If the player refuses the camera permission, the layers stay hidden and the error
is logged in the browser console.

## How the view is layered

The game is a stack of layers. A larger `zIndex` paints later, so it covers the smaller ones.
`GameLayersLayout` builds the stack and `GameLayerWrappers` makes each layer. Each layer has one place, in
`LayerOrder.ts`, which the viewport also sets as `--layer-*` custom properties for the stylesheets.

Without the camera, the stack fills the game container. With the camera, it is fitted to the
camera's aspect ratio and centred, so the whole game is inside what the camera can see. A 2.5D scene fills the
container instead, with each layer's grid of challenges as the [scene box](#fitting-the-view-to-the-floor). The
container's background shows in any space around the view. The game view is a size container, so game
templates can use `cqw` and `cqh` to follow it; `vw` and `vh` still follow the browser window. See the
[coordinate system](special-effects.md#coordinate-system).

The scene and camera layers sit inside one `.gameScene` wrapper, which a transition moves as a whole, players
included. A transition's cover sits in the viewport over all of it, players and dialogs included; only the debug
overlay, the loading bar and the HUD are above it. For a camera change, or a change between 2D and 2.5D, `#game-viewport` animates its `aspect-ratio` with a 2s CSS
keyframe between the current shape and the camera's or container's shape, keeping the old scene
visible until the swap.

| `zIndex` | Layer               | What it holds                                                                                       |
| -------- | ------------------- | --------------------------------------------------------------------------------------------------- |
| 1        | `scene-background`  | every shown scene's `backgroundTemplate`: the backdrop, and the floor's surfaces and areas          |
| 2        | `scene-interaction` | every shown scene's `interactionTemplate`, the players and the weather's particles, sorted together |
| 3        | scene-wide weather  | darkness, lightning and fog over the scene, players included ([weather](weather.md#layering))       |
| 4        | `scene-overlay`     | every shown scene's `overlayTemplate`: HUD-style text, dialogs and scrolls                          |
| 5        | QR                  | the outlines on QR codes, hidden while a dialog or scroll shows; scanning carries on                |
| 6        | webcam preview      | the small video (`CharacterCamera`), over everything in the scene                                   |
| 7        | hand markers        | the circles on camera players' hands, over dialogs                                                  |
| 8        | transition covers   | a [transition](videos.md#scene-transitions)'s cover, which hides everything beneath it              |
| 9        | debug overlay       | the floor and body-part markers; only when debugging                                                |
| 10       | loading bar         | progress while the next scene's resources load                                                      |
| 11       | HUD                 | the application's buttons (`HeadsUpDisplay`), and the panel to type QR codes in                     |

The battery and wake-lock notices are outside the viewport, fixed over the whole page at 1000, so they show whatever
the game is doing.

Each author layer spans the scenes shown: the overview's template, then the stage's, then the challenges' side by
side. So a challenge's opaque background hides only the backgrounds beneath it, not the overview's or stage's
interaction or overlay content. The background sits behind the players, so they seem to stand inside the scene. The
interaction layer's content sits in front of them, which lets a game put a doorway over them, for example, unless an
item is on the floor of a 2.5D scene. Nothing a game draws comes in front of the overlay.

**The pointer** goes through the scene layers, so decoration never blocks a click, the camera or the feet. Only
controls (buttons, links and form fields), a dialog's box, elements marked `takesClicks`, and the elements the scenes'
rules watch take it, with their children. [Floor areas](templating.2.5D.md#floor-tiles-and-areas) count for the feet and the camera
through anything drawn over them, so a player can stand on a mat under a post.

## Player positions

Every player has a position, worked out each frame from their **ground point**: the bottom of their silhouette, and
the middle of its lowest pixels across. It uses the silhouette rather than the feet because models often can't find
feet from behind. [ADR 0010](ADRs/0010-player-tracking-from-behind.md) explains the choice and the alternatives.

- **In a 2.5D scene**, the ground point goes through the inverse of the floor's homography to **floor coordinates**:
  x from 0 at the floor's left edge (as seen on screen, so mirroring is taken care of) to 100 at its right, and y from
  0 at the back to 100 at the front. Someone standing off the floor gets values outside 0–100.
- **In a 2D scene**, the position is the ground point as a percentage of the scene, x from the left and y from the top.
- **With `mouse-feet`**, the pointer is player 1, and its position goes through the same mapping.

The position keeps the lowest ground point of the last `cameraDepthWindowMs`, so a jump doesn't look like walking away:
stepping nearer shows at once, and stepping away shows after that time. It only moves across while the player is on
the ground, so it holds where they took off from through a jump. Moves smaller than `cameraDepthDeadband` are ignored,
so a player standing still doesn't flicker.

The engine uses each frame's position to sort players among [floor items](game-data.md#floor-placed-items), to
check items' thickness, and to work out where a falling player drops into the floor
([falling](special-effects.md#falling)). Rules and templates get a coarser copy as `game.players.N.x` and `.y` (see [player
tracking](player-tracking.md#where-players-stand)), so templates don't re-render every frame.

### Sorting players among floor items

In a 2.5D scene, a player passes in front of and behind the floor-placed items in `scene-interaction`, from any
shown scene: each is sorted by its floor y, and each player by theirs. The weather's depth bands sort among them too.
The rear and side walls stay behind every player, and the front wall and `screen-foreground` in front of them all.
Items that aren't floor-placed stay in front of every player. 2D scenes don't sort players at all: they sit behind
the interaction layer's content.

- **Don't wrap floor items in a layer of their own.** The interaction layer is one stacking context. If something in
  the template around an item creates another (for example with `transform`, `opacity` below 1, or `isolation`), the
  item can't be sorted with the players: the validator gives an error for an inline style that does it, and the
  engine warns about any it finds after each render. Placement sets the item's own `transform`, to stand it in the
  floor's perspective, so put any of yours on an element inside it.
- **It assumes a camera looking down at a flat floor.** Someone whose legs are hidden will seem further away than they
  are.

### Floor surfaces and the horizon

A 2.5D scene can draw [floor surfaces](game-data.md#floor-surfaces) in the floor's perspective: tiles, walls,
backgrounds, the floor background and the horizon. Each is the floor's homography carried on past its edges (walls are
raised from it by the same scaling as floor items), so they move with the calibration and reach the screen's edges. The
horizon line is where the floor's parallel edges meet: the image of the floor's line at infinity. With the default
corners it is level, near the screen's top. The horizon background stands at a finite distance just short of it, and
the floor background reaches back to the same distance, so nothing shows between them. `FloorSurfaces.ts` works out
every surface's corners on screen. A wall's ends can be moved with
[extents](templating.2.5D.md#walls-and-backgrounds), to meet another wall, reach the horizon or fill the screen's side.

### The back of the floor

The floor narrows towards the back, so a scene's back corners may be out of reach. Floor-placed items avoid this, as
every floor point is reachable. This was chosen over sliding players sideways by depth (people drift sideways when
walking forwards, and it amplifies jitter), and over warping the camera image to a rectangle (it distorts bodies, and
costs time every frame). Debug mode shades what is off the floor, and warns of any target of a foot or jump rule that
isn't floor-placed or a floor area, and that no player can stand on.

The layers ignore the mouse (`pointer-events: none`), including the silhouette, so clicks reach the
game's elements underneath. Each element's `id` says what a click or camera interaction does.

## How the silhouette is made

1. `CharacterCamera` asks for the chosen webcam (1280×720 by default) with `navigator.mediaDevices.getUserMedia`, puts
   the stream in a `<video>`, and shares the video and stream with the rest of the layout.
2. `CharacterCanvas` creates the configured vision model with `createVisionModel` (see
   [configuration](#configuration)), once while there is a stream. By default this is BodyPix MobileNetV1 on
   WebGPU, run in a web worker. Every model implements `FootstepsVisionModelImplementation` (`src/vision/`).
3. Once per new camera frame (`requestVideoFrameCallback`), the model returns a `VisionFrame`: for each person, a
   silhouette mask and key points for their hands, feet and head. As soon as it returns, it is given the next
   frame, and the frame it returned is reported and drawn while it works. A `PersonTracker` keeps each person's id
   stable between frames and smooths their key points. It also holds someone the model loses for a moment where
   they were, then fades them out, so the silhouette doesn't flicker ([ADR 0007](ADRs/0007-camera-flicker.md)).
4. For each player, `drawPeople` (`DrawPeople.ts`) draws the video onto their own canvas (`PlayerCanvases.ts`) and
   keeps only that player, with their edges blurred by `cameraFeatherPx`. `binary` keeps the players' own colours;
   `colored` tints each person in their own colour, for debugging. Each canvas sits in a wrapper of its own, laid over the others; the original canvas stays hidden, to measure against.
5. If the player chose to mirror the picture, the canvases are flipped with a CSS transform. The masks are always in
   the camera's own (unmirrored) orientation.
6. When the stream goes away, the model is disposed and the loop is cancelled. Starting a new stream loads a
   fresh model.

### Drawing players smaller (a spike)

Two settings, 1 (life-size) by default, try out a bigger-feeling set in a small room. Set them for a camera
configuration on the calibration page (**Player scale and motion**), or for one visit in the URL, which wins:

- **Player size, `?playerScale=0.6`,** draws each player at 60% of life size, shrunk about the point they stand on.
  Items marked `data-floor-player-sized`, like the demo's doors and rings, shrink with them; floor tiles and areas don't, as
  they must still cover their places.
- **Motion gain, `?motionGain=1.5`,** moves each player's position 1.5 times further from the floor's centre than they
  walk, and draws them there, bigger or smaller for the depth they are moved to. It multiplies the depth follower's
  steps too, so movement can look jerky (camera session 2): try player size alone first.

The drawn cut-out moves by CSS, and the masks and key points that touch things move with it, so a player's drawn hand
is where it touches. Who is a spectator, and the debug list's positions, still use where the player really stands.
Hands move with the body: a hand reaching out reaches as far as it really does, scaled down, rather than by the gain.
`VirtualPlayers.ts` holds the maths.

## QR codes

Players can hold up QR codes or Aztec codes, printed or on a phone, as game input. The camera reads them alongside the
players, in its own worker, at most `qrScansPerSecond` frames a second ([configuration](configuration.md)), with the
reader (zxing-wasm) served by the game. `qrReader: "native"` uses the browser's own `BarcodeDetector` instead, where
it has one; on an M1 it was slower, and missed Aztec codes ([benchmarks](model-benchmarks.md)).
[ADR 0013](ADRs/0013-qr-code-detection.md) explains the choices. The rules demo's **QR codes** stage shows everything
here.

A scene reads codes while its `qr.enabled` is true, or a [`qrScanning`](rules.md#actions) action has turned it on for
this showing. Codes are read from the camera (`avatar.mode: "camera"`), or typed in (below).

```json
"qr": { "enabled": true, "autoSubmit": true, "outlineStyle": { "stroke": "gold", "strokeWidth": 4 }, "holdMs": 1000 }
```

| Key            | What it does                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------- |
| `enabled`      | Reads codes from when the scene shows. Defaults to false.                                                             |
| `outlineStyle` | SVG styles for the `polygon.qr-outline` drawn round each code. No outlines without it, except in debug mode.          |
| `autoSubmit`   | In a challenge scene, submits each code's text as an answer as it appears, as the `answer` action does.               |
| `holdMs`       | How long a code may go unseen, keeping its last place, before it has gone. Defaults to 1000.                          |
| `codes`        | The codes the scene expects, to print (below). Answers it auto-submits, and plain trigger `code`s, needn't be listed. |

The narrowest scene shown sets each key, as with [avatar modes](game-data.md#scene-and-avatar-modes), and codes are
read while any shown scene reads them.

### What rules and templates see

`game.qr` holds the codes seen now, in the order they appeared (two copies of one text are two codes). Positions are
in % of the scene box, as 2D player positions are, and are updated at most `qrUpdatesPerSecond` a second while codes
move, so templates don't re-render every frame.

| Name                    | What it is                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------- |
| `game.qr.count`         | How many codes are seen.                                                                                      |
| `game.qr.texts`         | Their texts.                                                                                                  |
| `game.qr.csv`           | Their texts joined with commas; a text with a comma or a quote is quoted, with its quotes doubled.            |
| `game.qr.corners`       | Each code's corners in its own orientation: its top left, top right, bottom right and bottom left as printed. |
| `game.qr.screenCorners` | Each code's corners by where they are on screen: `topLeft`, `topRight`, `bottomRight` and `bottomLeft`.       |

QR [triggers](rules.md#qr-triggers) fire rules as codes appear, disappear, cover elements or come near them.

### Elements on codes

An element with one of these attributes is drawn onto a code's four corners, in its perspective, and hidden while it
has no code. The engine sets `data-qr-visible` on it while it shows, for the game's own styles.

| Attribute                        | Puts the element on                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| `data-qr-position="any"`         | A code no other such element has, keeping the same one while it is seen.                    |
| `data-qr-position-match="text"`  | The first code with that text, or matching `/pattern/flags`.                                |
| `data-qr-position-index="0"`     | The code at that place in `game.qr.texts`; a negative index counts back from the last (-1). |
| `data-qr-orientation-fix="true"` | Added to any of them: keeps the element upright by the screen, however the code is turned.  |

Give it a fixed size, and lay it out at its container's top left: the engine draws it from there.

### Typing codes in

While a scene reads codes, **Q** opens a panel to type a code's text, as if holding it up. The code appears as an
upright square at the player (player 1 in a camera scene, the pointer otherwise, or the scene's centre), or moves
there if it is already shown, and stays until removed from the panel's list. Typed codes are read in any avatar mode,
so a scene played by mouse can take codes too; they fire rules, answer riddles and carry elements just as held-up codes
do. Escape closes the panel.

### Printing and performance

A game that reads codes shows a QR icon on its tile, and its landing page offers **QR codes**:
`<game>.printables.zip`, with each code the game expects as `<text>.qrcode.png` and `<text>.aztec.png` (characters a
file name can't hold become `_`). The codes are each scene's `qr.codes`, the answers of challenges that auto-submit,
and trigger `code`s that aren't patterns. Codes only a template names (`data-qr-position-match`) must be listed in
`qr.codes`.

Bigger codes read from further away; how far, with a real camera, is still to be measured. Print in black on white,
with a white margin of four squares round each QR code, on matt paper so lights don't glare. Aztec codes need no
margin, and their bullseye centre copes well with angles. Short texts make bigger squares, so read further. A phone
works too, with its brightness up.

Reading a 720p frame takes about 4 ms on an M1 ([benchmarks](model-benchmarks.md)), off the main thread, so it doesn't
slow the players' tracking.

## Configuration

The vision model, camera and jump settings are app config, set in the `.env` files or for one visit in the URL
query: see [Configuration](configuration.md). For example, `?visionModel=mediapipe&visionWorker=false` tries
MediaPipe Pose on the main thread. [ADR 0004](ADRs/0004-vision-optimisations.md) and
[ADR 0005](ADRs/0005-vision-models.md) explain the choices and measurements.

## How interactions work

Camera interactions fire scene [rules](game-data.md#rules-and-state) whose trigger is an `interact`:

```json
{
  "on": { "interact": ["click", "hand-enter"], "target": "#stages-link-stage-1", "threshold": 0.5 },
  "do": [{ "enterStage": "stage-1" }]
}
```

The trigger names the elements (any CSS selector), which interactions it accepts, and how much of the body part
must be inside an element. `threshold` defaults to `1`. Any scene that is showing can have them, including a
stage's shared scene and its challenges.

| Interaction                                                    | Detected from                                                                                         |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `click`                                                        | A mouse click, or Enter/Space on a focused element                                                    |
| `mouse-enter`                                                  | The mouse moving onto the element (not the camera)                                                    |
| `mouse-exit`                                                   | The mouse moving off the element (not the camera)                                                     |
| `hand-enter`                                                   | Either hand, unless it touches the edge of the picture or of the part shown on screen                 |
| `foot-enter`                                                   | Either foot                                                                                           |
| `head-enter`                                                   | The head                                                                                              |
| `body-enter`                                                   | The whole silhouette                                                                                  |
| `any-enter`                                                    | Any single body part, or the whole silhouette                                                         |
| `hand-exit`, `foot-exit`, `head-exit`, `body-exit`, `any-exit` | The matching `-enter` no longer holding                                                               |
| `jump`                                                         | A jump that takes off from and lands on the element                                                   |
| `jump-from`                                                    | A jump that takes off from the element                                                                |
| `jump-onto`                                                    | A jump that lands on the element                                                                      |
| `near-enter`, `near-exit`                                      | The silhouette coming within, or leaving, `within` of the element ([near](game-data.md#interactions)) |

A **body part** is a region of the player's silhouette. A hand or foot is a disc around its key point, scaled to
the player's head; the head is the box its top, bottom and sides span; the body is the whole silhouette. A
**threshold** is the fraction of a body part that must be inside the element's rectangle: `inside pixels / total
pixels of that part`. It is clamped to 0–1. The default, `1`, needs the whole part inside; `0` only needs one
pixel. `hand-enter`, `foot-enter` and `any-enter` fire when any one of their parts meets the threshold.

Interactions are **edge-triggered**: one fires when the player has met the condition for
`visionStableFrames` frames in a row (2 by default, so a one-frame flicker doesn't count), not on every frame
they hold it. Moving away re-arms it, so a second approach fires again. A player who already
meets the condition when their monitor starts (when camera mode starts, after a scene change or reset, or on
coming back into view) enters once they have held it for those frames.

With `holdMs` on the trigger, an `-enter` fires only once the player has also held it that long; moving away
before then starts the wait again. An **`-exit`** fires when an `-enter` that fired stops holding for
`visionStableFrames` frames, or when the player who held it leaves the camera's view (once the tracker drops
them). Clearing the monitors for a transition doesn't fire exits.

### Jumps

A **jump** is measured by how far the lower foot moves, as a fraction of the player's height (from their feet to the
top of their head), so near and far players, children and adults, jump alike. Sideways motion is ignored. All three
jump interactions fire as the player lands, on the elements their feet were on when they took off and when they
landed.

1. The feet stand still (within `jumpStill`) for at least `jumpMinGroundedMs`.
2. They rise at least `jumpMinRise` above where they stood. That is the take-off.
3. They come back down at least `jumpMinDescent` of the rise, within `jumpMaxAirtimeMs` of leaving the ground. That
   is the landing. A frame where the model loses the feet in the air is skipped.
4. A rise still going after `jumpMaxRiseMs`, or a jump that doesn't land in time, is abandoned. Wherever the feet
   are then is the ground. This is how stepping back, which raises the feet in the image, is told from a jump.

The settings' defaults are listed under [Configuration](configuration.md#jumps).
[ADR 0008](ADRs/0008-jump-detection.md) explains the model and how the defaults were chosen.

Clicks remain the keyboard-accessible route. A camera interaction fires the same rule a click would, through
`useGameRules` (`src/components/core/GameRulesHook.ts`), so `enterStage` still ignores locked and completed stages.

An element only counts where it is the **topmost** thing under the body part, as a click would find it: an
element covered by another doesn't respond, unless the rule sets `"includeCovered": true`. The check is one
`document.elementFromPoint` per body part and element, at the centre of where the part overlaps the element, and
only once the threshold is met, so it stays cheap every frame. The silhouette, the camera preview and the debug
overlay take no pointer events, so they never count as covering.

While a scene or camera transition is running, clicks and camera interactions are ignored. The
scene is `inert`, the monitors are cleared, and the camera hook drops frames. The fresh monitors
ignore whatever holds on their first frame, so a held hand cannot fire as the new scene arrives.

### From frame to event

`CharacterCanvas` calls `onPlayersChange` once per frame with every player's mask, key points and feet,
and the frame's timestamp. [Spectators](player-tracking.md#spectators) are left out. Each frame, `usePlayerInteractions` runs every camera rule's selector inside its
scene's templates (found by `data-scene-scope`), so elements can appear, move and disappear between frames. It
builds a mask-space rectangle for each element, keeps one `PlayerMonitor` per player, and passes the monitors'
events to `useGameRules`. The rectangle conversion mirrors the x axis if the canvas is mirrored, and
`screenPointForMaskPoint` maps back for the covering check.

The monitors remember each element by a key: its `id`, or a key generated for an element without one (held in a
`WeakMap`, so it goes with the element). An element without an `id` that a re-render replaces gets a new key, and
counts as new, so give an `id` to elements whose interactions should carry over.

## Debugging

In the HUD's menu, **Debug mode** switches the debug aids on and off. They start off, unless the URL
has `?debug=true` (the [`debug` setting](configuration.md)). In camera mode they:

- tint each player differently, and draw [spectators](player-tracking.md#spectators) like any other player;
- mark each player's head, hands and feet, with the same drawing as the calibration page. In a 2.5D scene, the floor is
  outlined, and each foot is green on it and red off it. A player the tracker is holding while they are missed is
  marked faded (they can't interact until found again);
- show the vision stats readout in the screen's top left corner: the frame rate, the time each step takes (inference, tracking,
  monitors, drawing), and the people, hands and feet found. `?showFps=true` shows the readout on its own;
- draw a bright green line through the ground point each player's [position](#player-positions) comes from: in a
  2.5D scene it runs between the floor's edges at their depth, sloping as the floor does, and what is off the floor is
  shaded; in a 2D scene it is level.
- list each person found, below the stats: their player number, whether they play, watch as a spectator, or are held,
  where they stand on the floor, how far outside it they are, and how long a change between player and spectator has
  been waiting. A player stuck as a spectator while standing on the floor shows here.

Lower a rule's `threshold` when testing interactions, and use the feet markers to see where the
camera thinks the player is. Switching the debug aids restarts the tracking loop with the new
mask type, and cancels the old one; check the console for model or "disposed" errors after
toggling it.

### Recording

While debugging a game with the camera on, the HUD's menu shows **Record** just below **Debug mode**. It records the camera, and what the game made of
each frame it processed, so a moment that went wrong (eg. a player turning into a spectator) can be examined afterwards,
or replayed in tests.

- **Countdown:** recording starts [`recordingCountdownSeconds`](configuration.md) (5 s) after **Record**, so you can
  walk from the laptop into place. The seconds left show large over the scene, even with the menu closed or popped out. **Stop** during the countdown calls
  it off.
- **Recording:** a red "● Recording" and the time show beside **Stop** in the menu while it runs, and a red dot, "Recording 7s" and a stop button show at the top of the game, so it can be stopped without the menu. **Stop** ends it, and it stops itself after
  [`recordingMaxSeconds`](configuration.md) (60 s), as it is meant for short clips.
- **Downloading:** the recording is held in memory until **Download** saves it as a zip. Downloading it, starting
  another, or leaving the game discards it.
- **The screen too:** with [`recordingScreen`](configuration.md) on (`?recordingScreen=true`), **Record** first asks
  to share the tab, and records the game's screen beside the camera, from the same moment, to show what the players
  saw. Declining records the camera alone. Sharing ends with the recording, or from the browser's own sharing bar.
- **What the model saw:** with [`recordingModelFrames`](configuration.md) on (`?recordingModelFrames=true`), each
  frame keeps the very picture the model was given, as a JPEG, so a replay or fixture sees exactly it rather than the
  video's frame nearest its time. It is costly: about 60–180 MB a minute, as the pictures are stored, not compressed
  again. The replay page shows each frame's picture below its details. Frames already with the model when **Record**
  was pressed have none.
- **Consent:** recordings never leave the browser unless downloaded. Ask anyone in view before recording them.

The zip holds:

| File                                | What it holds                                                                                         |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `video.webm` (or `.mp4` in Safari)  | the camera at its full size and frame rate                                                            |
| `screen.webm` (or `.mp4`)           | the game's screen, with `recordingScreen` on and the tab shared                                       |
| `recording.json`                    | the camera, the floor's corners, the app's settings, and each processed frame (below)                 |
| `masks/<frame>-<person>.bin`        | each person's mask in a frame, one byte per pixel (1 for the person), row by row, at the frame's size |
| `masks/<frame>-<person>-strays.bin` | the stray patches removed from that person's mask, when there were any                                |
| `inputs/<frame>.jpg`                | the picture the model was given for a frame, with `recordingModelFrames` on                           |

Each frame in `recording.json` has its `timestamp`, its `videoMs` (where it is in the video), the model's time, its
mask size, its `input` (the model's picture's file, if kept), `detected` (each person the model found: key points, scale, and their mask's file) and `players` (each
person tracked: number, role, floor position, distance off the floor, and smoothed key points), and `states` (what is
happening to each player the game knows: `active`, `leaving`, `frozen` or `removed`, so a player who falls into a pit
isn't mistaken for one the tracker lost). `scenes` lists the scenes played, each from its `fromMs`. `rules` lists each
rule the game fired, at its `atMs`: its scene, its place in the scene's rules, its trigger as written, and the element,
interaction and player that fired it, so a recording shows what the game did as well as what it saw. `labels` is
empty, for labelled recordings later. `RecordingFormat.ts` describes it all.

The video frame at `videoMs` is the picture the model was given to within about a frame, so a replay sees the same
picture most of the time, not always. The video has no seek index, so read its frames by playing it;
`tests/browser/recordings.ts` has helpers to unzip a recording and read its frames.

**Replaying:** `/replay` (<http://localhost:5173/replay>) opens a downloaded zip in the browser, without uploading it.
It plays the camera's video with what the game saw drawn over it, frame by frame: each person's outline, tinted as in
debug mode, their hands (yellow), feet (green) and head (red), and a label with their player number, role, state and
floor position. Each video's heading says the frame shown ("Camera view, frame 12 / 305"). A recorded screen plays
beside the camera, in step with it, each as wide as its shape needs to fill the row.

Below the videos, a **timeline** runs the length of the recording: a bar for each player seen, coloured by where they
were (playing, a spectator, held, frozen or leaving), blank while they weren't seen, and a tick for each rule fired
(hover over one to see it). A red frame marker follows the video; drag it and drop it to move the video there. **<** and **>** below the bars step through the frames the game processed, and the
details below list each frame's people, the scenes showing, and the rules fired since the frame before. Recordings
made before scenes, states and rules were recorded open too, without them.

## Where the code lives

| Path                                                                                           | What it does                                                                                                                                              |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/config/AppConfig.ts`                                                                      | the settings, their defaults, and reading them from `.env` and the URL                                                                                    |
| `src/components/camera/CharacterCamera.tsx`                                                    | webcam stream and the preview video                                                                                                                       |
| `src/components/camera/CameraChoice.ts`                                                        | the saved camera choice, its size and mirror setting                                                                                                      |
| `src/components/camera/Webcams.ts`                                                             | the [known webcams](webcams.md), and the sizes offered for a camera                                                                                       |
| `src/components/landing/CameraPicker.tsx`                                                      | the landing page's camera and configuration dropdowns, checkbox, preview, warnings and floor buttons (`useCameraPicker.ts`)                               |
| `src/components/setup/`                                                                        | the [setup planner](#planning-the-space)'s calculations, number fields, starting camera, isometric drawing and screen view (`src/pages/SetupPlanner.tsx`) |
| `src/components/camera/PlayerCanvases.ts`                                                      | one canvas and wrapper per player, and the hidden reference canvas                                                                                        |
| `src/components/camera/PlayerRegistry.ts`                                                      | stable player ids and numbers, player states, and notes of lost players; see [player tracking](player-tracking.md)                                        |
| `src/components/camera/PlayerStatic.ts`                                                        | how a player's static changes over time                                                                                                                   |
| `src/components/camera/PlayerPosition.ts`                                                      | each player's ground point, held through jumps, and their position on the floor or in the scene                                                           |
| `src/components/camera/Spectators.ts`                                                          | who is a [spectator](player-tracking.md#spectators), off the floor, and who has returned elsewhere                                                        |
| `src/components/camera/PositionPublisher.ts`                                                   | players' positions for rules and templates: quantised, with hysteresis, rate-limited                                                                      |
| `src/components/core/layout/FloorPlacement.ts`                                                 | placing, scaling and sorting floor items, kept through re-renders; the debug warning for targets off the floor                                            |
| `src/components/camera/UprightQuad.ts`                                                         | where a standing floor item's corners go, upright in the floor's perspective and turned by `data-floor-rotate`                                            |
| `src/components/core/effects/FallClip.ts`                                                      | where a falling player is hidden: load-bearing floor, and the line along the floor they drop behind                                                       |
| `src/components/camera/PlayerScaling.ts`                                                       | player size and motion gain as the calibration page edits and saves them                                                                                  |
| `src/components/core/layout/FloorSurfacePlacement.ts`                                          | drawing floor surfaces onto the screen with a `matrix3d`, sizing their boxes, and their painting order                                                    |
| `src/components/camera/CharacterCanvas.tsx`                                                    | tracking loop; draws the silhouettes; reports players and feet; the stats readout                                                                         |
| `src/debug/Recorder.ts`                                                                        | debug recordings: the video, each frame's masks and players, zipped                                                                                       |
| `src/debug/RecordingFormat.ts`                                                                 | the shape of a recording's `recording.json`                                                                                                               |
| `src/debug/RuleLog.ts`                                                                         | logging the rules that fire while recording, and handing them to the recorder                                                                             |
| `src/debug/ReplayTimeline.ts`                                                                  | the replay page's timeline: each player's bar, and the rules fired at a frame (drawn by `src/components/debug/ReplayTimeline.tsx`)                        |
| `src/components/camera/DrawPeople.ts`                                                          | cuts the people out of the video, and tints them for debugging                                                                                            |
| `src/components/camera/DrawPlayers.ts`                                                         | draws each player on their canvas, frozen or with static, sorted to their floor depth; hides or styles spectators                                         |
| `src/components/camera/PlayerMonitor.ts`                                                       | turns body-part coverage and feet into edge-triggered interactions                                                                                        |
| `src/components/camera/JumpDetector.ts`                                                        | follows a player's feet for jumps                                                                                                                         |
| `src/components/camera/CameraSupport.ts`                                                       | whether the browser offers a camera, the camera request, the cameras listed, and feet position                                                            |
| `src/components/camera/FloorGeometry.ts`                                                       | every conversion between the camera picture, the screen and the floor; the crop and the scene box                                                         |
| `src/components/camera/FloorSurfaces.ts`                                                       | where floor tiles, walls, backgrounds, the floor background and the horizon appear on screen                                                              |
| `src/components/camera/FloorCalibration.ts`                                                    | each camera configuration's saved floor                                                                                                                   |
| `src/components/camera/FloorOverlay.tsx`                                                       | the floor outline and body-part markers, for calibration and debugging                                                                                    |
| `src/components/landing/CalibrationView.tsx`                                                   | the calibration page                                                                                                                                      |
| `src/components/camera/FrameStats.ts`                                                          | frame rate, inference time, and what each frame found                                                                                                     |
| `src/vision/FootstepsVisionModelImplementation.ts`                                             | the base class every vision model implements, with the body-part queries                                                                                  |
| `src/vision/BodyPart.ts`, `VisionTypes.ts`                                                     | our body parts, and the frames models return                                                                                                              |
| `src/vision/VisionQueries.ts`                                                                  | body parts at a point or in an area; splitting one silhouette between people                                                                              |
| `src/vision/Tracking.ts`                                                                       | stable player ids, key-point smoothing, holding lost players, and filling gaps                                                                            |
| `src/vision/models/`                                                                           | BodyPix, MediaPipe Pose and MoveNet, and the tfjs backend choice                                                                                          |
| `src/vision/VisionWorkerProxy.ts`, `vision.worker.ts`                                          | runs a model in a web worker                                                                                                                              |
| `src/components/core/logic/AvatarModeUtils.ts`                                                 | per-scene avatar mode, mouse-feet look and spectator settings resolution, and what each mode can fire                                                     |
| `src/components/core/layout/MouseFeetHook.ts`                                                  | [mouse-feet](#mouse-feet): the pointer as player 1's feet, their footprint, and drags as jumps                                                            |
| `src/components/core/layout/MouseFeetAvatar.tsx`                                               | [mouse-feet](#mouse-feet): the feet drawn at the pointer, and lifted mid-jump                                                                             |
| `src/components/core/logic/GameClickUtils.ts`                                                  | targets, and the state changes for clicks and interactions                                                                                                |
| `src/components/core/layout/GameLayersLayout.tsx`                                              | the layer stack, scene transitions, shared camera state, and the interaction hook                                                                         |
| `src/components/core/layout/useSceneTransition.ts`                                             | runs scene changes: waits for resources, plays transitions (`SceneTransitions.ts`), times the camera reshape and reduced motion                           |
| `src/components/core/layout/PlayerInteractionHook.ts`                                          | one monitor per player, and mask-space target rectangles                                                                                                  |
| `src/vision/qr/`                                                                               | [QR codes](#qr-codes): the reader's worker (zxing or the browser's) and its proxy, following codes between scans, and their geometry                      |
| `src/components/core/layout/QrScanning.ts`, `QrLayer.tsx`, `QrProjection.ts`, `QrSimPanel.tsx` | reading codes while a scene asks, codes typed in, their outlines, and elements drawn onto them                                                            |
| `src/components/core/QrRulesHook.ts`, `logic/QrMonitor.ts`, `logic/QrSettings.ts`              | `game.qr`, auto-submitted answers, QR triggers, and each scene's QR settings                                                                              |
| `src/components/core/layout/GameLayerWrappers.tsx`                                             | one wrapper component per layer; it loads the tracking loop and its models only once a game turns the camera on                                           |
| `src/components/core/effects/`                                                                 | [special effects](special-effects.md): their targets, and playing them on items and players                                                               |

## Testing

Unit tests cover the camera choice and its configurations (`tests/CameraPicker.test.tsx`, `tests/Webcams.test.ts`), player depth (`tests/PlayerPosition.test.ts`), per-player
canvases (`tests/PlayerCanvases.test.ts`), the avatar mode resolution (`tests/AvatarModeUtils.test.ts`), mouse-feet (`tests/MouseFeetHook.test.tsx`, `tests/MouseFeetAvatar.test.tsx`), the monitor and its jump
interactions (`tests/PlayerMonitor.test.ts`), jump detection (`tests/JumpDetector.test.ts`), feet (`tests/CameraSupport.test.ts`), the floor geometry and mask rectangles (`tests/FloorGeometry.test.ts`), saved
floors (`tests/FloorCalibration.test.ts`), the floor overlay (`tests/FloorOverlay.test.tsx`), the calibration page
(`tests/CalibrationView.test.tsx`), the
tracking loop (`tests/CharacterCanvas.test.tsx`), spectators (`tests/Spectators.test.ts`, `tests/DrawPlayers.test.ts`), the config (`tests/AppConfig*.test.ts*`), each vision
model and the worker proxy (`tests/*Model.test.ts`, `tests/VisionWorkerProxy.test.ts`), the body-part
queries and tracking (`tests/VisionQueries.test.ts`, `tests/Tracking.test.ts`), and the layout and game
wiring, including the scene fades and camera reshape timings, waiting for a camera shape, and reduced
motion.

The browser suite runs the real vision pipeline in Chromium against a fake webcam. It samples the
viewport mid-reshape, waits for the new scene to fade in, and checks that the fitted game view
contains every stepping stone:

```bash
npx playwright install chromium  # once
scripts/run-browser-tests.sh
```

It runs locally and in CI ([browser tests](dev-overview.md#browser-tests)), needs network access for any model but
the bundled BodyPix default, and takes about 5 minutes on Apple Silicon. The opt-in vision benchmark shows the fake webcam 25 photos of people and reports, for each, the frame
rate, inference time, and the people, hands and feet found:

```bash
VISION_BENCH=1 scripts/run-browser-tests.sh vision-bench
VISION_BENCH=1 VISION_BENCH_QUERY="&visionModel=mediapipe" scripts/run-browser-tests.sh vision-bench
```

The fake webcam is 1280×720, like the real camera (`VISION_BENCH_CAMERA=640x480` changes it).
`VISION_BENCH_SHOTS=<folder>` also saves each scene's debug view, named `VISION_BENCH_LABEL-<scene>.png`. See [manual testing](testing/manual-testing.md) for what it proves, the
manual checks with a real camera, and how to debug a failure.
