# Sample elements

Copy-and-paste HTML for each part of a 2.5D scene, with a picture of how it looks. Each sample is a scene's templates,
one file for each layer it uses, as a game's scene has a `backgroundTemplate`, an `interactionTemplate` and an
`overlayTemplate`:

- **background**: the surfaces (sky, floor, backgrounds) and floor areas, behind everything that stands;
- **interaction**: what stands on the floor, such as walls and floor items, sorted by depth among the players;
- **overlay**: text and buttons over the scene, in front of every player.

Paste each file into its tab (**Background**, **Interaction** or **Overlay**) in the scene renderer
(<http://localhost:5173/scene-renderer> when running locally), and clear the tabs a sample has no file for. Most samples
add a plain floor so you can see where they stand. The pictures are taken in that renderer, with the default floor.

[Positions, sizes and units](../positions-sizes-units.md) explains the units, and
[floor surfaces](../game-data.md#floor-surfaces) and [floor-placed items](../game-data.md#floor-placed-items) say what
each class and attribute does.

The samples use colours and CSS gradients so they need no resources. In a game, use your own pictures as
[resources](../game-data.md#resources): `background: url('{{resources.sky}}')`.

## The screen background

For a scene with no floor or sky, such as a title. It fills the whole screen, square on, behind everything; the
overlay's title lays out in the scene box as usual.

```html [docs/tutorials/samples/screen-background.background.html]
<div class="screen-background" style="background: radial-gradient(circle at 50% 40%, #fdf6e3, #b58900)"></div>
```

```html [docs/tutorials/samples/screen-background.overlay.html]
<h1 style="margin-top: 30cqh; text-align: center; font-size: 8cqw">Title</h1>
```

![A title on a radial gradient that fills the screen](images/screen-background.png)

## The horizon and the sky

`horizon-background` is the furthest backdrop. It stands upright at the horizon and fills the screen above it. The
floor background reaches back to meet it.

```html [docs/tutorials/samples/horizon-background.background.html]
<div class="horizon-background" style="background: linear-gradient(#1e5799, #7db9e8 80%, #fff)"></div>

<div class="floor-background" style="background: #6a4"></div>
```

![A blue sky above a green floor that runs back to the horizon](images/horizon-background.png)

## The floor background

The endless floor, from the bottom of the screen to the horizon. The engine sizes its box, so size a texture with
`--floor-unit` to keep it at the floor's scale: here each square is 10 floor units, a tenth of the floor's width.

```html [docs/tutorials/samples/floor-background.background.html]
<div
  class="floor-background"
  style="
    background: repeating-conic-gradient(#8b5 0 25%, #7a4 0 50%) 0 0 / calc(var(--floor-unit) * 20)
      calc(var(--floor-unit) * 20);
  "
></div>
```

![A green checked floor receding towards the top of the screen](images/floor-background.png)

## Walls

Walls stand on the floor's edges. How high one stands depends on how you size it.

### At its content's height

With no height set, the wall's box's shape sets its height. A box 15% as high as it is wide makes a wall 15 floor
units high, as the floor is 100 wide.

```html [docs/tutorials/samples/wall-content-height.background.html]
<div class="floor-background" style="background: #ca8"></div>
```

```html [docs/tutorials/samples/wall-content-height.interaction.html]
<div
  class="rear-wall"
  style="aspect-ratio: 100 / 15; background: repeating-linear-gradient(#eee 0 2%, #b54 0 25%), #b54"
></div>
```

![A striped wall along the back of the floor](images/wall-content-height.png)

### At a set height

`data-floor-height` sets the height in floor units, whatever the box. The engine sizes the box.

```html [docs/tutorials/samples/wall-set-height.background.html]
<div class="floor-background" style="background: #ca8"></div>
```

```html [docs/tutorials/samples/wall-set-height.interaction.html]
<div class="rear-wall" data-floor-height="20" style="background: #c55"></div>
<div class="left-wall" data-floor-height="20" style="background: #a44"></div>
<div class="right-wall" data-floor-height="20" style="background: #a44"></div>
```

![Three red walls, 20 floor units high, around the back and sides of the floor](images/wall-set-height.png)

### Filling the screen

`data-fill-height` stretches a wall up to the top of the screen, and `data-fill-width` stretches a rear or front wall
out to the screen's sides. Together they make a room.

```html [docs/tutorials/samples/wall-fill-screen.background.html]
<div class="floor-background" style="background: #ca8"></div>
```

```html [docs/tutorials/samples/wall-fill-screen.interaction.html]
<div class="rear-wall" data-fill-height data-fill-width style="background: #eee8d5"></div>
<div class="left-wall" data-fill-height style="background: #d9d2bd"></div>
<div class="right-wall" data-fill-height style="background: #d9d2bd"></div>
```

![A room: cream walls reaching the top of the screen, around a floor](images/wall-fill-screen.png)

## Backgrounds

Backgrounds are upright, like walls, but stand further out (50 floor units by default; `data-wall-distance` sets it).
Use them for hills, buildings or trees around the floor.

```html [docs/tutorials/samples/backgrounds.background.html]
<div class="horizon-background" style="background: linear-gradient(#7db9e8, #fff)"></div>
<div class="floor-background" style="background: #6a4"></div>

<div
  class="rear-background"
  data-wall-distance="100"
  data-fill-width
  style="
    aspect-ratio: 100 / 20;
    background: radial-gradient(ellipse at 50% 100%, #385 60%, transparent 61%) 0 100% / 25% 100% repeat-x;
  "
></div>
<div class="left-background" data-wall-distance="30" style="aspect-ratio: 100 / 15; background: #496"></div>
<div class="right-background" data-wall-distance="30" style="aspect-ratio: 100 / 15; background: #496"></div>
```

![Rounded hills across the back, and hedges at both sides, under a sky](images/backgrounds.png)

## Floor areas

`data-floor-area="left back right front"` lays an element flat on that rectangle of the floor. Feet only count where
it's drawn, so a round pond is round to stand on.

```html [docs/tutorials/samples/floor-area.background.html]
<div class="floor-background" style="background: #6a4"></div>

<div
  id="pond"
  data-floor-area="30 30 70 60"
  style="background: radial-gradient(#39f 60%, #27c 69%, transparent 70%)"
></div>
```

![A blue oval pond lying flat on a green floor](images/floor-area.png)

## Floor items

`data-floor-y` (and `data-floor-x`) stands an item on a floor spot, scaled for its distance. Size it as it would look at
the front of the floor. It stands upright in the floor's perspective, facing the floor's front. `data-floor-height`
lifts it above the floor, and `data-floor-anchor` says which point of it sits on the spot: the lantern's centre hangs 20
floor units up. `data-floor-rotate` turns an item about its upright axis, in degrees: the hedge, turned 90, runs from
the back of the floor to the front, facing its left edge.

```html [docs/tutorials/samples/floor-items.background.html]
<div class="floor-background" style="background: #6a4"></div>
```

```html [docs/tutorials/samples/floor-items.interaction.html]
<div
  id="near-tree"
  data-floor-x="25"
  data-floor-y="90"
  style="width: 10cqw; height: 25cqh; background: #262; border-radius: 50% 50% 0 0"
></div>
<div
  id="far-tree"
  data-floor-x="75"
  data-floor-y="10"
  style="width: 10cqw; height: 25cqh; background: #262; border-radius: 50% 50% 0 0"
></div>
<div
  id="lantern"
  data-floor-x="50"
  data-floor-y="50"
  data-floor-height="20"
  data-floor-anchor="center center"
  style="width: 4cqw; height: 4cqw; background: gold; border-radius: 50%; box-shadow: 0 0 2cqw gold"
></div>
<div
  id="hedge"
  data-floor-x="88"
  data-floor-y="55"
  data-floor-rotate="90"
  style="width: 40cqw; height: 14cqh; background: #3a5; border-radius: 2cqh 2cqh 0 0"
></div>
```

![Two identical trees, the far one drawn smaller, a glowing lantern floating between them, and a hedge running back to front on the right](images/floor-items.png)

An item sized for a person, such as a door or a ring to reach for, can also have `data-floor-player-sized`, so it is
drawn at the players' scale when calibration draws them smaller or larger than life
([sized for a person](2-5d-scene.md#step-5-posts-on-the-floor)).

## Clickable elements

Anything a template draws can be clicked; a rule says what happens. Give the element an `id` for the rule to target,
and `role="button"` and `tabindex="0"` so keyboard players can reach it too.

```html [docs/tutorials/samples/clickable.background.html]
<div class="screen-background" style="background: #234"></div>
```

```html [docs/tutorials/samples/clickable.interaction.html]
<div
  id="bell"
  role="button"
  tabindex="0"
  aria-label="Ring the bell"
  style="
    width: 15cqw;
    aspect-ratio: 1;
    margin: 30cqh auto 0;
    background: gold;
    border-radius: 50% 50% 10% 10%;
    cursor: pointer;
  "
></div>
```

![A gold bell shape on a dark screen](images/clickable.png)

A rule in the scene's data reacts to the click. This one is from the Demo scenes game's lamps:

```json [public/games/rules-demo.json]
{
  "on": { "interact": "click", "target": "#lamp-1" },
  "if": "not state.done",
  "do": [{ "set": { "lamp1": "not state.lamp1" } }, { "sound": "chime" }]
},
```

See [rules](../game-data.md#rules) and [interactions](../game-data.md#interactions).

## Standable elements

Something to stand on is usually a floor area, so that feet count only where it's drawn. Decoration lets the pointer
through, so feet reach the floor area beneath whatever stands above it; class `takesClicks` makes an element block the
pointer instead. In the renderer, the mouse is the player's feet.

```html [docs/tutorials/samples/standable.background.html]
<div
  class="floor-background"
  style="
    background: #c42 radial-gradient(#fa3, transparent) 0 0 / calc(var(--floor-unit) * 10) calc(var(--floor-unit) * 10);
  "
></div>
<div id="stone" data-floor-area="40 40 60 60" style="background: #888; border-radius: 45%"></div>
```

![A grey stone lying on a floor of lava](images/standable.png)

A `foot-enter` rule reacts to standing on it. The demo's "Bridge across lava" stage uses `foot-enter` on each section of
a bridge, and on the lava:

```json [public/games/rules-demo.json]
{
  "on": { "interact": ["foot-enter"], "target": "#lava", "threshold": 0.05 },
  "if": "not state.warning and not state.falling",
  "do": [
    { "set": { "warning": "true" } },
…
},
{
  "on": { "interact": ["foot-enter"], "target": "#bridge-2", "threshold": 0.05 },
  "if": "state.on == 1",
  "do": [
    { "set": { "on": "2" } },
```

The [2.5D scene tutorial](2-5d-scene.md) builds that stage.

### Floor that holds a player up

`data-floor-load-bearing` on a floor area says it holds a player up. When a player falls (`player-fall`), they sink
into load-bearing floor where they stand, or, standing anywhere else, such as in a pit, drop behind the first
load-bearing floor in front of them. The topmost area under their feet decides, so a pit laid over a load-bearing
floor is a hole in it. The stone above could have it, to hide a player who falls on the lava just behind it
([floor that holds a player up](2-5d-scene.md#bridge-across-lava)).

## Putting it together

A whole scene, made from the samples above: sky, with a skyline of houses and trees drawn in an inline SVG, grass
with tufts, a tiled courtyard with a knee-high picket fence round the back and sides, a pond with stepping stones, an
open archway and a door a little lower than life, a lantern hanging at chest height, and a title. The fence, doors and
lantern are sized with [person-scale values](../positions-sizes-units.md#person-scale), so they keep their size in any
room; CSS `calc` scales the doors to 0.8 of `{{scale.door}}`. It is the scene renderer's starting scene: tick
**Show floor** to see how it sits on the floor. Each part is labelled with a comment.

```html [docs/tutorials/samples/courtyard.background.html]
<!-- Sky, and the hills, houses and trees beyond the fence, brought close so the horizon shows -->
<div
  class="horizon-background"
  data-wall-distance="150"
  style="background: linear-gradient(#3b6ea5, #9cc3e4 75%, #e8eef0)"
></div>
<div class="rear-background" data-wall-distance="40" data-fill-width style="aspect-ratio: 100 / 12">
  <!-- A skyline, drawn twice side by side, so wide screens trim its ends rather than its rooftops -->
  <svg viewBox="0 0 1000 60" preserveAspectRatio="xMidYMax slice" style="width: 100%; height: 100%; display: block">
    <g>
      <path d="M0 60V44Q40 34 90 42T200 40T320 38T420 41T500 39V60Z" fill="#6f8f5a" />
      <rect x="40" y="30" width="44" height="22" fill="#d8c8a8" />
      <path d="M34 31L62 12L90 31Z" fill="#9a5a44" />
      <rect x="74" y="14" width="6" height="10" fill="#8a4a3a" />
      <rect x="55" y="40" width="8" height="12" fill="#6a4a3a" />
      <circle cx="125" cy="30" r="14" fill="#4f7a4a" />
      <rect x="122" y="40" width="6" height="12" fill="#5a4636" />
      <path d="M160 52L170 18L180 52Z" fill="#3e6248" />
      <path d="M178 52L186 26L194 52Z" fill="#456b4e" />
      <rect x="238" y="18" width="18" height="34" fill="#b8b0a2" />
      <path d="M235 19L247 0L259 19Z" fill="#7a6e66" />
      <rect x="244" y="26" width="6" height="8" fill="#4e4a48" />
      <rect x="300" y="32" width="50" height="20" fill="#a85a48" />
      <path d="M296 33L325 20L354 33Z" fill="#6e4a40" />
      <ellipse cx="385" cy="28" rx="7" ry="22" fill="#4a6e44" />
      <circle cx="440" cy="33" r="16" fill="#577f4c" />
      <circle cx="460" cy="38" r="11" fill="#4c7444" />
      <path d="M0 60V52Q60 48 120 52T250 51T380 52T500 51V60Z" fill="#5d7a48" />
    </g>
    <g transform="translate(500 0)">
      <path d="M0 60V44Q40 34 90 42T200 40T320 38T420 41T500 39V60Z" fill="#6f8f5a" />
      <rect x="40" y="30" width="44" height="22" fill="#d8c8a8" />
      <path d="M34 31L62 12L90 31Z" fill="#9a5a44" />
      <rect x="74" y="14" width="6" height="10" fill="#8a4a3a" />
      <rect x="55" y="40" width="8" height="12" fill="#6a4a3a" />
      <circle cx="125" cy="30" r="14" fill="#4f7a4a" />
      <rect x="122" y="40" width="6" height="12" fill="#5a4636" />
      <path d="M160 52L170 18L180 52Z" fill="#3e6248" />
      <path d="M178 52L186 26L194 52Z" fill="#456b4e" />
      <rect x="238" y="18" width="18" height="34" fill="#b8b0a2" />
      <path d="M235 19L247 0L259 19Z" fill="#7a6e66" />
      <rect x="244" y="26" width="6" height="8" fill="#4e4a48" />
      <rect x="300" y="32" width="50" height="20" fill="#a85a48" />
      <path d="M296 33L325 20L354 33Z" fill="#6e4a40" />
      <ellipse cx="385" cy="28" rx="7" ry="22" fill="#4a6e44" />
      <circle cx="440" cy="33" r="16" fill="#577f4c" />
      <circle cx="460" cy="38" r="11" fill="#4c7444" />
      <path d="M0 60V52Q60 48 120 52T250 51T380 52T500 51V60Z" fill="#5d7a48" />
    </g>
  </svg>
</div>

<!-- Grass to the horizon: muted, with patches of earth and scattered tufts -->
<div
  class="floor-background"
  style="
    --tuft: radial-gradient(ellipse 3% 20% at 50% 100%, #4f6b34 0 100%, transparent 0);
    --earth: radial-gradient(closest-side, #7d6e4a, #7d6e4a88 60%, transparent);
    background:
      var(--tuft) 0 0 / calc(var(--floor-unit) * 13) calc(var(--floor-unit) * 11),
      var(--tuft) calc(var(--floor-unit) * 6) calc(var(--floor-unit) * 4) / calc(var(--floor-unit) * 19)
        calc(var(--floor-unit) * 17),
      var(--earth) calc(var(--floor-unit) * 20) 0 / calc(var(--floor-unit) * 40) calc(var(--floor-unit) * 25),
      var(--earth) calc(var(--floor-unit) * 70) calc(var(--floor-unit) * 40) / calc(var(--floor-unit) * 90)
        calc(var(--floor-unit) * 55),
      #67803f;
  "
></div>

<!-- A tiled courtyard, ten tiles across -->
<div
  data-floor-area="0 0 100 100"
  style="aspect-ratio: 1; background: repeating-conic-gradient(#ddd 0 25%, #bbb 0 50%) 0 0 / 20% 20%"
></div>

<!-- A pond, and stepping stones across it -->
<div
  id="pond"
  data-floor-area="20 35 80 70"
  style="background: radial-gradient(#39f 60%, #27c 69%, transparent 70%)"
></div>
<div id="stone-1" data-floor-area="30 48 38 56" style="background: #888; border-radius: 45%"></div>
<div id="stone-2" data-floor-area="46 46 54 54" style="background: #888; border-radius: 45%"></div>
<div id="stone-3" data-floor-area="62 44 70 52" style="background: #888; border-radius: 45%"></div>
```

```html [docs/tutorials/samples/courtyard.interaction.html]
<!-- A knee-high white picket fence round the back and sides: pointed pickets on two rails, with gaps between -->
<div
  class="rear-wall"
  data-floor-height="{{scale.knee}}"
  style="
    background:
      conic-gradient(from 150deg at 50% 0, #fafafa 60deg, transparent 0) 0 0 / calc(var(--floor-unit) * 4)
        calc(var(--floor-unit) * 2) repeat-x,
      linear-gradient(
          90deg,
          transparent calc(var(--floor-unit) * 0.85),
          #f2f2f2 0 calc(var(--floor-unit) * 3.15),
          transparent 0
        )
        0 calc(var(--floor-unit) * 2) / calc(var(--floor-unit) * 4) 100% repeat-x,
      linear-gradient(#d8d8d8 0 0) 0 35% / 100% calc(var(--floor-unit) * 1) no-repeat,
      linear-gradient(#d8d8d8 0 0) 0 80% / 100% calc(var(--floor-unit) * 1) no-repeat;
  "
></div>
<div
  class="left-wall"
  data-floor-height="{{scale.knee}}"
  style="
    background:
      conic-gradient(from 150deg at 50% 0, #ececec 60deg, transparent 0) 0 0 / calc(var(--floor-unit) * 4)
        calc(var(--floor-unit) * 2) repeat-x,
      linear-gradient(
          90deg,
          transparent calc(var(--floor-unit) * 0.85),
          #e4e4e4 0 calc(var(--floor-unit) * 3.15),
          transparent 0
        )
        0 calc(var(--floor-unit) * 2) / calc(var(--floor-unit) * 4) 100% repeat-x,
      linear-gradient(#c8c8c8 0 0) 0 35% / 100% calc(var(--floor-unit) * 1) no-repeat,
      linear-gradient(#c8c8c8 0 0) 0 80% / 100% calc(var(--floor-unit) * 1) no-repeat;
  "
></div>
<div
  class="right-wall"
  data-floor-height="{{scale.knee}}"
  style="
    background:
      conic-gradient(from 150deg at 50% 0, #ececec 60deg, transparent 0) 0 0 / calc(var(--floor-unit) * 4)
        calc(var(--floor-unit) * 2) repeat-x,
      linear-gradient(
          90deg,
          transparent calc(var(--floor-unit) * 0.85),
          #e4e4e4 0 calc(var(--floor-unit) * 3.15),
          transparent 0
        )
        0 calc(var(--floor-unit) * 2) / calc(var(--floor-unit) * 4) 100% repeat-x,
      linear-gradient(#c8c8c8 0 0) 0 35% / 100% calc(var(--floor-unit) * 1) no-repeat,
      linear-gradient(#c8c8c8 0 0) 0 80% / 100% calc(var(--floor-unit) * 1) no-repeat;
  "
></div>

<!--
  Two doorways, a little low (0.8 of a door's size, so players stoop a little) and drawn at the players' scale: an
  open stone archway near the front, to see players through, and a wooden door at the back
-->
<div
  id="near-arch"
  data-floor-x="12"
  data-floor-y="88"
  data-floor-player-sized
  style="
    box-sizing: border-box;
    width: calc(0.8cqw * {{scale.doorWidth}});
    height: calc(0.8cqw * {{scale.door}});
    border: calc(0.8cqw * {{scale.doorWidth}} / 6) solid #a59a88;
    border-bottom: 0;
    border-radius: 50% 50% 0 0 / 30% 30% 0 0;
  "
></div>
<div
  id="far-door"
  data-floor-x="85"
  data-floor-y="15"
  data-floor-player-sized
  style="
    box-sizing: border-box;
    width: calc(0.8cqw * {{scale.doorWidth}});
    height: calc(0.8cqw * {{scale.door}});
    border: calc(0.8cqw * {{scale.doorWidth}} / 8) solid #a59a88;
    border-bottom: 0;
    border-radius: 50% 50% 0 0 / 30% 30% 0 0;
    background:
      radial-gradient(circle at 80% 55%, #d4af37 0 3%, transparent 4%),
      repeating-linear-gradient(90deg, #7a4a2a 0 18%, #5e3920 0 20%);
  "
></div>

<!--
  A lamp post as tall as the doorways, and a lantern hanging from its arm on a chain to chest height, all drawn at the
  players' scale. The lantern is the middle of a box reaching up to the arm; CSS calc does the sums Handlebars can't.
-->
<div
  id="lamp-post"
  data-floor-x="56"
  data-floor-y="86"
  data-floor-anchor="left bottom"
  data-floor-player-sized
  style="
    box-sizing: border-box;
    width: 7cqw;
    height: calc(0.8cqw * {{scale.door}});
    border-left: 1cqw solid #3a3a3a;
    border-top: 0.6cqw solid #3a3a3a;
  "
></div>
<div
  id="lantern"
  data-floor-x="62"
  data-floor-y="86"
  data-floor-height="{{scale.chest}}"
  data-floor-anchor="center center"
  data-floor-player-sized
  style="
    width: 4cqw;
    height: calc(1.6cqw * {{scale.door}} - 2cqw * {{scale.chest}});
    background:
      linear-gradient(#3a3a3a 0 0) 50% 0 / 0.3cqw 50% no-repeat,
      radial-gradient(closest-side, #fff6c0, gold 60%, #c90 95%, transparent) 50% 50% / 4cqw 4cqw no-repeat;
    filter: drop-shadow(0 0 1cqw gold);
  "
></div>
```

```html [docs/tutorials/samples/courtyard.overlay.html]
<!-- Plain HTML: a title in the scene box, in front of everything -->
<h1
  style="
    position: absolute;
    top: 2cqh;
    width: 100%;
    margin: 0;
    text-align: center;
    color: white;
    font: bold 5cqh system-ui;
    text-shadow: 0 0 1cqh #000;
  "
>
  The courtyard
</h1>
```

![A courtyard: a checked floor inside a white picket fence, a pond with three stepping stones, a stone archway, a wooden door and a lantern on a post, with grass, houses, trees and sky beyond and a title above](images/courtyard.png)

Things to try in it:

- Set the fence's `data-floor-height` to `{{scale.waist}}`, and it reaches a player's waist.
- Move the far door's `data-floor-y` from 15 to 95, and it grows as it comes to the front.
- Add `data-fill-width` to the left wall to see a validation warning, or `data-depth="3"` to the lantern to see a
  problem.
- Add [weather](../weather.md): it is declared in the scene's data, not its template, as
  `"weather": [{ "type": "snow", "intensity": 0.5 }, { "type": "dark", "intensity": 0.4 }]`. The scene renderer's
  **Weather** fieldset tries it out on the pasted template.
