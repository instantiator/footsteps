# A 2.5D scene

In a 2.5D scene, the game is fitted to the floor of the room. Things stand on the floor and shrink as they go further
back, players walk in front of them and behind them, and walls, hills and sky fill the screen around the floor. This
tutorial builds a room to walk around, then a bridge over a floor of lava. It follows the **Demo scenes**
game's "Walk around" and "Bridge across lava" stages; every snippet is quoted from `public/games/rules-demo.json` and
`public/games/rules-demo/`.

Start from [your first game](your-first-game.md) and [a scene without a camera](scene-without-camera.md).
[Positions, sizes and units](../positions-sizes-units.md) is a one-page summary of the measurements, and
[sample elements](sample-elements.md) has a picture of each part used here.

## The floor

Before playing a 2.5D game with the camera, the player marks the floor: the part of the room they can walk around on,
as the camera sees it. They do it once per camera, on the landing page, and the calibration page explains how
([calibrating the floor](../camera-mode.md#calibrating-the-floor)). Without a camera, the game uses a default floor.

You never place anything in screen pixels. Instead you use **floor coordinates**, which work in every room:

![The floor in perspective: x runs 0 to 100 from left to right, y runs 0 at the back to 100 at the front. A tree stands at x 30, y 60, and a star floats at x 75, y 30, 20 units up.](images/floor-coordinates.svg)

- x runs from 0 at the floor's left edge to 100 at its right; y from 0 at the back to 100 at the front.
- Heights and distances are in the same units: 100 is the floor's width.
- Things standing on the floor stand upright and face its front edge, so on a floor the camera sees at an angle they
  line up with it. `data-floor-rotate` turns one about its upright axis, in degrees: 90 faces the floor's left edge,
  -90 its right, and 180 its back.
- The scene's HTML lays out in the **scene box**, a rectangle at the floor's shape, standing on the screen's bottom
  edge. `%`, `cqw` and `cqh` are fractions of it ([fitting the view](../camera-mode.md#fitting-the-view-to-the-floor)).

## Step 1: a 2.5D scene, with feet

The game's scenes are 2.5D, and the walk-around challenge plays with the camera, or, without one, with the mouse as
the player's feet:

```json [public/games/rules-demo.json]
"modules": {
  "scene": "2.5D",
  "avatar": { "mode": "mouse" },
…
"purpose": "challenge-in-progress",
"avatar": { "mode": "camera", "fallback": "mouse-feet" },
```

With `mouse-feet`, the pointer is player 1's feet: moving it over the floor walks, and it fires the same `foot-enter`
rules a camera player's feet would ([mouse-feet](../camera-mode.md#mouse-feet)). The feet are drawn as a footprint on
the floor; `"feet": { "color": "orange" }` beside `mode` changes its colour. It's the quickest way to try a 2.5D
scene: open it with `?noCamera=true` to play by mouse even with a camera.

The game's `modules` also set how [spectators](../game-data.md#spectators), people the camera sees standing off the
floor, are drawn: faded and grey, and never playing.

## Step 2: sky, ground and hills

A scene draws into three layers, each from a template of its own ([layers](../game-data.md#layers)):

- `backgroundTemplate`: what never comes in front of anything: the sky, the ground and the other background surfaces,
  and the floor areas;
- `interactionTemplate`: what stands on the floor, the floor items and walls, which sort by depth among the players;
- `overlayTemplate`: text, scores, hints and buttons, in front of the players and the weather, like a HUD.

The room has one of each:

<!-- prettier-ignore -->
```json [public/games/rules-demo.json]
"interactionTemplate": { "sourceType": "relative", "templateSource": "rules-demo/depth.html" },
"backgroundTemplate": { "sourceType": "relative", "templateSource": "rules-demo/depth.background.html" },
"overlayTemplate": { "sourceType": "relative", "templateSource": "rules-demo/depth.overlay.html" }
```

The validator gives an error for anything in the wrong one: a floor item, wall or `screen-foreground` outside
`interactionTemplate`, or a floor area or background surface outside `backgroundTemplate`. The error says which
template to move it to.

The background template starts with the surfaces furthest away. Each is an element with a surface class, drawn by the
engine in the floor's perspective, out to the screen's edges ([floor surfaces](../game-data.md#floor-surfaces)).

```html [public/games/rules-demo/depth.background.html]
<div class="horizon-background demo-horizon"></div>
<div class="floor-background demo-ground"></div>
<div class="rear-background demo-hills" data-fill-width></div>
```

- `horizon-background` is the sky: it stands at the horizon and fills the screen above it.
- `floor-background` is the ground, from the bottom of the screen back to the horizon.
- `rear-background` stands behind the floor, 50 floor units back. `data-fill-width` stretches it to the screen's
  sides. With no height set, its box's shape sets its height: `aspect-ratio: 4` makes it a quarter as high as it is
  wide.

```css [public/games/rules-demo/rules-demo.css]
.demo-horizon {
  background: linear-gradient(#457b9d, #a8dadc 90%, #f1faee);
}
.demo-ground {
  background: #52796f;
}
/* … */
.demo-hills {
  aspect-ratio: 4;
  background:
    radial-gradient(ellipse 30% 35% at 25% 100%, #2d6a4f 98%, transparent),
    radial-gradient(ellipse 40% 25% at 70% 100%, #40916c 98%, transparent);
  background-size: calc(var(--floor-unit, 1cqw) * 200) 100%;
}
```

`--floor-unit` is the size of a floor unit in the box, where the engine sizes it, so the hills repeat every 200 floor
units ([box scale](../positions-sizes-units.md#positions-sizes-and-units)).

**Look for:** open the walk-around with `?noCamera=true&debug=true`. Sky, grass and hills fill the screen. Debug
outlines the floor in blue and shades what's off it.

## Step 3: tiles on the floor

A floor area lies flat on a rectangle of the floor: `data-floor-area="left back right front"`. The room has sixteen
tiles, each 25 units square, and one of them is a spring:

```html [public/games/rules-demo/depth.background.html]
<div class="demo-tile" data-floor-area="0 0 25 25"></div>
<div class="demo-tile demo-tile-dark" data-floor-area="25 0 50 25"></div>
…
<div class="demo-tile" data-floor-area="0 50 25 75"></div>
<div id="depth-spring" class="demo-tile demo-spring" data-floor-area="25 50 50 75"></div>
```

The tiles are see-through, so a camera player's room shows through them:

```css [public/games/rules-demo/rules-demo.css]
.demo-tile {
  background: rgba(241, 250, 238, 0.45);
}
.demo-tile-dark {
  background: rgba(29, 53, 87, 0.45);
}
/* A spring in the floor: coils seen from above */
.demo-spring {
  background: repeating-radial-gradient(circle, #adb5bd 0 6%, #495057 6% 10%);
}
```

The spring is a target for a rule. Feet only count on a floor area where it's drawn, and they reach it through
anything drawn over it, such as a post standing in front ([standing on a floor area](../game-data.md#floor-surfaces)):

```json [public/games/rules-demo.json]
{
  "on": { "interact": ["foot-enter"], "target": "#depth-spring" },
  "if": "not state.sprung",
  "do": [
    { "set": { "sprung": "true" } },
    {
      "series": [
        { "effect": "player-spin-away", "durationMs": 1000 },
        { "resetChallenge": true, "delayMs": 500 }
      ]
    }
  ]
},
```

`player-spin-away` spins a camera player off the screen ([spin away](../special-effects.md#spin-away)). The
[series](../game-data.md#series-and-parallel-groups) resets the challenge once the spin has ended, and a short pause
after. The mouse has no body to spin, so with the mouse the spin ends at once, and the challenge resets after the
pause.

**Look for:** a chequered floor. Move the pointer onto the spring, and the challenge starts again.

## Step 4: walls

Walls stand on the floor's edges, so they go in the interaction template. Like the hills, these take their height from
their shape: a box 12% as high as it is wide makes a wall 12 floor units high, knee height on a floor a few metres
wide.

```html [public/games/rules-demo/depth.html]
<div class="rear-wall demo-wall"></div>
<div class="left-wall demo-wall"></div>
<div class="right-wall demo-wall"></div>
```

```css [public/games/rules-demo/rules-demo.css]
.demo-wall {
  aspect-ratio: 100 / 12;
  background: repeating-linear-gradient(90deg, #bc6c25 0 9%, #8f4d1c 9% 10%);
}
```

Surfaces paint back to front, whatever order they're written in: sky, ground, backgrounds, floor areas, then walls.
The rear and side walls stay behind every player, and the front wall in front of them all. [Sample elements](sample-elements.md)
shows walls at a set height, and walls that fill the screen.

## Step 5: posts on the floor

A **floor item** stands on a floor spot, scaled for its distance ([floor-placed items](../game-data.md#floor-placed-items)).
It goes in the interaction template. Size it as it would look at the front of the floor, and give it `data-floor-x`
and `data-floor-y`:

<!-- prettier-ignore -->
```html [public/games/rules-demo/depth.html]
<div id="depth-far" class="demo-depth-item" data-floor-x="20" data-floor-y="30">Far</div>
<div id="depth-near" class="demo-depth-item{{#if state.lit}} demo-depth-lit{{/if}}" data-floor-x="75" data-floor-y="80">Near</div>
```

```css [public/games/rules-demo/rules-demo.css]
/* Posts for a player to walk behind and in front of, sized as at the front of the floor, where the engine stands them */
.demo-depth-item {
  position: absolute;
  left: 0;
  top: 0;
```

- The item's bottom centre stands on the spot. `data-floor-anchor` picks another point, and `data-floor-height` lifts
  it off the floor, as the [floor items sample](sample-elements.md#floor-items) does with a lantern.
- **Facing the floor.** The engine stands the item upright in the floor's perspective, facing the floor's front, as if
  it were a card standing on the floor: on a floor seen at an angle, its foot follows the floor's slope. Give it
  `data-floor-rotate` to turn it, for a wall across the room or a sign facing the side. Placement sets the item's CSS
  `transform`, so put any `transform` of your own, such as a lean, on an element inside it.
- **Sized for a person.** A thing sized for a person, such as a door, or a ring to reach for, can have
  `data-floor-player-sized`. When the [calibration page](../camera-mode.md#drawing-players-smaller-a-spike) draws
  players smaller or larger than life, it is drawn at their scale too, so it stays in reach. Floor tiles and areas
  never change size, as they must cover their places on the floor.
- **Depth sorting.** Floor items sort among the players by their floor y, in any scene: a player further back than a
  post walks behind it, and one further forward walks in front
  ([sorting players](../camera-mode.md#sorting-players-among-floor-items)). Don't wrap floor items in an element with
  a `transform`, `opacity`, `filter` or `isolation`, which would stop them sorting. The validator gives an error for
  one in a wrapper's inline style, and the game warns in the browser's console of any it finds as it plays,
  stylesheets included.
- **Standing by an item.** A player's feet only overlap a post on screen when they stand behind it, so to light the
  post from anywhere around it, give it a floor area round its base, a mat, and watch feet on that instead. The mat
  goes in the background template, and feet reach it through the post:

<!-- prettier-ignore -->
```html [public/games/rules-demo/depth.background.html]
<div id="depth-near-mat" class="door-area" data-floor-area="56 55 94 105"></div>
```

The near post lights while the player stands on its mat:

```json [public/games/rules-demo.json]
{
  "on": { "interact": ["foot-enter"], "target": "#depth-near-mat" },
  "do": [{ "set": { "lit": "true" } }]
},
{
  "on": { "interact": ["foot-exit"], "target": "#depth-near-mat" },
  "do": [{ "set": { "lit": "false" } }]
}
```

`data-floor-thickness` is the other way to tie an item to where the player stands: a band of floor y, centred on the
item, that a camera player must stand in for their interactions with it to count. The demo's doors use it, so a hand
on a door only counts from close by.

**Look for:** two posts, the far one smaller, and a mat round the near one. Move the pointer onto the mat, and the
post turns yellow; move off it, and it goes dark.

## Step 6: text and buttons over the scene

Anything that isn't floor-placed or a surface is plain HTML. Put it in the overlay template, in front of the players
and the weather, like a HUD. The hint and the player's position are text over the scene. Like any decoration they let
the pointer through, so they don't cover the floor for the mouse; only controls, like the button, and the elements the
scene's rules target take it ([what can be clicked or touched](../game-data.md#what-can-be-clicked-or-touched)). Give
anything else that should block the pointer the `takesClicks` class.

<!-- prettier-ignore -->
```html [public/games/rules-demo/depth.overlay.html]
<p class="demo-depth-hint">Walk around the posts. Stand on the near one's mat to light it. Mind the spring!</p>
…
<button id="depth-done" type="button" class="demo-depth-done">Done</button>
```

The "Done" button completes the challenge on a click. Scrolls and dialogs sit in front of the players too: the stage
opens with a scroll that introduces the room, as a challenge of its own before the walk-around.

```json [public/games/rules-demo.json]
"id": "walk-around-intro",
"label": "Walk intro",
"solution": { "answers": ["walk"] },
```

[Using players' floor positions](floor-positions.md) adds the ring that follows the player, and the position text.

## Step 7: start in the right place

Like the other stages, this one shares the demo's **grid reset**, a reset scene that waits for the player to stand on
Start before the room appears ([reset scenes](../game-data.md#reset-scenes)). Its template is a dark grid, with the
front-left cell lit up:

```html [public/games/rules-demo/reset.html]
<div id="reset-start" class="grid-start" data-floor-area="0 80 20 100">Start</div>
```

Its message is in its overlay template, over everything else:

<!-- prettier-ignore -->
```html [public/games/rules-demo/reset.overlay.html]
<p id="reset-message" class="grid-message">{{#if state.ready}}Get ready!{{else}}Stand on Start, or put your mouse on it{{/if}}</p>
```

The game defines it once, by name, and each stage asks for it:

```json [public/games/rules-demo.json]
"resetScenes": {
  "start": {
    "showOn": "every-show",
    "scene": "2.5D",
    "avatar": { "mode": "camera", "fallback": "mouse-feet" },
```

**Look for:** "Stand on Start, or put your mouse on it". Put the pointer on the yellow cell: a chime, a
countdown from 3, and then the posts appear.

## Bridge across lava

The last stage puts these pieces to work. The whole floor background is lava, except a zig-zag bridge, about a
person's width, from the Start cell to a stone landing where a life-size door stands. The bridge is five SVG paths in one floor area covering the whole floor, so the SVG's coordinates are
floor percentages. This is the challenge's **background** template, so everything in it, bridge included, stays behind
the player.

<!-- prettier-ignore -->
```html [public/games/rules-demo/bridge.html]
<div class="demo-screen" style="--metre: calc(1cqw * {{scale.metre}})">
  <div class="screen-background cavern-dark"></div>
  <div class="rear-background cavern-rock" data-fill-width></div>
  <div id="lava" class="floor-background lava"></div>
  <!-- A zig-zag bridge about 0.5 m wide (on the default floor) in five sections, drawn in floor percentages; only its
       painted shapes catch feet -->
  <div class="bridge-floor" data-floor-area="0 0 100 100" data-floor-load-bearing>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none">
…
```

The door stands on the floor, so it's in the interaction template, with the red glow that warns a player on the lava.
A `screen-foreground` covers the screen in front of every player:

<!-- prettier-ignore -->
```html [public/games/rules-demo/bridge-front.html]
<div id="door" class="bridge-door" data-floor-player-sized data-floor-x="82" data-floor-y="2" data-floor-thickness="24" role="button" tabindex="0"></div>
…
{{#if state.warning}}<div class="screen-foreground bridge-glow"></div>{{/if}}
```

The lava's glow is sized in floor units, so it keeps one size from the front of the floor to the horizon, and the cavern
wall behind it is layered gradients, with no pictures:

```css [public/games/rules-demo/rules-demo.css]
.lava {
  background: radial-gradient(circle, #ffd166, #ef476f 60%, #c1121f) 0 0 / calc(var(--floor-unit) * 20) repeat;
}
```

A foot on the lava warns the player, with `player-static`, a red glow in the template, and a `highlight` on the
player. Stepping back on the bridge ends it, but 2 s on the lava (`holdMs`) makes the player fall, and starts again:

```json [public/games/rules-demo.json]
{
  "on": { "interact": ["foot-enter"], "target": "#lava", "threshold": 0.05 },
  "if": "not state.warning and not state.falling",
  "do": [
    { "set": { "warning": "true" } },
    { "effect": "player-static", "pixelSize": 2, "proportion": 1, "easeMs": 800 },
…
},
{
  "on": { "interact": ["foot-enter"], "target": "#lava", "threshold": 0.05, "holdMs": 2000 },
  "if": "not state.falling",
```

Stepping onto the next section sets where the player is, and the section behind them quakes, falls with `item-fall`,
and is then hidden (`visibility: hidden`), so it stops covering the lava. The area and its SVG ignore the pointer, and
only the paths' painted shapes catch it, so the lava shows through everywhere else:

```json [public/games/rules-demo.json]
{
  "on": { "interact": ["foot-enter"], "target": "#bridge-2", "threshold": 0.05 },
  "if": "state.on == 1",
  "do": [
    { "set": { "on": "2" } },
```

The bridge covers the lava, so standing on it isn't standing on the lava. The lava is a surface, not a floor area, so
an element drawn over it that takes the pointer, as the bridge's sections do, takes the touch ([what can be clicked or touched](../game-data.md#what-can-be-clicked-or-touched)). Once a section has gone, the
lava shows through where it was.

**Floor that holds a player up.** The bridge's floor area has `data-floor-load-bearing`. A player who falls
(`player-fall`) drops into the floor where they stood, shrinking a little as they go, and load-bearing floor decides
where they disappear ([falling](../special-effects.md#falling)):

- standing on load-bearing floor, they sink into it below their own feet: on the bridge's floor area, which covers
  the whole floor, a player who stays on the lava sinks into it;
- standing anywhere else, such as a pit, they drop behind the first load-bearing floor in front of them.

The topmost floor area under the player's feet decides, so a pit (with no `data-floor-load-bearing`) laid over a
load-bearing floor is a hole in it. The pits stage marks its floor, and its start and door mat, but not its pits:

<!-- prettier-ignore -->
```html [public/games/rules-demo/pits.html]
<div class="demo-pits-floor" data-floor-area="0 0 100 100" data-floor-load-bearing></div>
…
<div id="pit-1" class="pit" data-floor-area="0 63 70 80"></div>
<div id="pit-2" class="pit" data-floor-area="30 31 100 49"></div>
```

**Look for:** stand on Start and the bridge appears under you. Step along it, and each section falls behind you. Step
off onto the lava, and the screen's edge glows red; stay there and you fall and start again. From the last section, stand in
front of the door for half a second, or touch it, to finish ([sizing to a person](../positions-sizes-units.md#person-scale)
describes the door's rules).

## Next

- [Using players' floor positions](floor-positions.md): where players stand, in rules and templates.
- [Converting a scene to 2.5D](converting-to-2-5d.md): moving an existing scene onto the floor.
- [Sample elements](sample-elements.md) and the scene renderer, for trying surfaces and floor items by themselves.
- [Videos](../videos.md): cut-scenes, and videos placed in a scene, played by rules.
