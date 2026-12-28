# Game data

A game is one `GameData` object (`src/entities/data/GameData.ts`), authored as JSON in its own file that a [game repository](game-repository-data.md) references, or inline in the repository. Its JSON schema, generated from the types, is `public/schemas/game-data-schema.json`. Check a game with `./validate-game.sh path/to/game.json`, which validates its schema, that its resource files, templates and resource names can load, and that its [rules](#rules-and-state) compile, as the game checks them when it loads.

## Structure

```text
GameData
├── title, description                 shown as-is; the description goes on the landing-page tile
├── tileGraphic?                       resource name of the tile's background image (see Landing tile)
├── promoted?                          listed on the home page's Games tab, not its Archive (default false)
├── gameContainerStyle                 applied to the game's outer container
├── config?                            { sequential, autoAdvanceStages, replayable? }
├── modules?                           { scene?, avatar? }: how scenes are laid out, and what stands in for the player
├── resources?                         name → { type, target }        (see Resources)
├── resetScenes?                       name → reset scene, shared by name (see Reset scenes)
├── sounds?                            resource names of music and sound effects (see Sounds)
├── reward?                            { animation, particleCount? }: celebration on stage completion
├── credits?                           [{ text, url? }]: credits for third-party media (see Credits)
├── stylesheets?                       resource names of CSS files to load (see Stylesheets)
├── gameGuide?                         whether the game has a game guide for the operator and host (see Game guides)
├── setupGuide?: GameSetupStep[]       what to set up before the game, in order (see Game guides)
├── scenes: GameOverviewScene[]    the screens shown when no stage is open
└── stages: GameStageData[]
    ├── id
    ├── label?                         a very short name, eg. "Ring collection", for the HUD's scene list
    ├── scenes?: GameStageScene[]  a "shared" scene behind the stage's challenges
    ├── showOverview?                  show the overview behind this stage (default false)
    ├── challengeChunking?             how many challenges show at once (default 1; more than 1 must be 2D)
    ├── gameGuideData?                 what the game guide shows for the stage, above its challenges
    └── challenges: GameChallengeData[]
        ├── id
        ├── label?                     a very short name for the HUD's scene list
        ├── notes?                     reminders for the operator, in the HUD's Operator notes panel
        ├── gameGuideData?             what the game guide shows for the challenge (see Game guides)
        ├── scenes: GameChallengeScene[]
        └── solution: GameChallengeSolution
            └── answers, ignoreCase, trimWhitespace, ignoreWhitespace
```

- **`config.sequential`** (default `true`) unlocks only the first stage at the start. Each completed challenge then unlocks the first stage that isn't complete. With `false`, every stage starts unlocked.
- **`config.autoAdvanceStages`** decides what happens when a stage is complete. With `true`, the game goes straight to the next incomplete stage. Otherwise it returns to the `game-overview-stages` scene if it has one, and goes straight on if it doesn't.
- **`config.replayable`** (default `false`) lets a completed stage be entered again. It starts afresh: its challenges are reset, so it is incomplete until it is completed again. Party games uses it, so players can replay any game.
- **`solution`**: an answer matches if it equals any of the `answers` after the optional case and whitespace normalisation. All three normalisations default to `true`.

## Scenes

Scenes were once called displays. Game data that still uses `displays` or `resetDisplay` fails validation and loading, naming the new key.

Every scene has a `purpose`, which says when it shows, and a `component`, which says how it renders (`src/entities/data/scenes/`).

| Level     | Purposes                                                                | Chosen by                                                                                               |
| --------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Game      | `game-overview-title`, `game-overview-stages`, `game-overview-complete` | `gameState.current.overviewScene`. The game starts on the title if it has one, otherwise on the stages. |
| Stage     | `shared`                                                                | Shown whenever that stage is open                                                                       |
| Challenge | `challenge-title`, `challenge-in-progress`, `challenge-completed`       | Unsolved: the first it has of title, in-progress, completed. Solved: of completed, in-progress, title.  |

The selection code is `calcOverviewScene`, `calcStageScene` and `calcChallengeScene` in `src/components/core/logic/RenderDataUtils.ts`. Once every stage is complete, the overview switches to `game-overview-complete`, or falls back to the title, and then to the stages.

Any scene's component can have **state** and **rules**, which respond to clicks, the camera, animations,
timers and changes in the game: see [Rules and state](#rules-and-state). A click on the title screen that no rule
takes moves on to the stages overview. Clicks remain the keyboard-accessible route; for keyboard access, see
[clickable elements in templates](dev-overview.md#clickable-elements-in-templates).

### Scene and avatar modes

`modules` sets two things for the whole game, and any scene (or reset scene) can override either with its own
`scene` or `avatar`:

```json
"modules": {
  "scene": "2D",
  "avatar": { "mode": "camera", "fallback": "mouse", "preview": true }
}
```

**`scene`** is how a scene is laid out:

| `scene` | Layout                                                                                                                                                                                                                                                 |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `2D`    | A full-screen background, the players among the scene's content, and an overlay in front. The default.                                                                                                                                                 |
| `2.5D`  | As `2D`, fitted to the floor the player [calibrated](camera-mode.md#calibrating-the-floor): the scene is laid out in a scene box at the floor's shape, so players' feet stay in view all over the floor, and its surfaces fill the rest of the screen. |

A game with any `2.5D` scene asks a player using the camera to calibrate the floor before starting. In a `2.5D` scene,
items can be [placed on the floor](#floor-placed-items), and players pass in front of and behind them. The scene mode
resolves most specific first: `2.5D` if any active challenge sets it, else `2D` if one does, then the open stage's
`shared` scene, the overview scene, the game's `modules`, and finally `2D`. A reset scene's setting is over its
parent's. Nanny's Magic Trifle and Demo scenes are `2.5D` games; Demo scenes' jump and duck, lamps, riddle and doors stages set `2D` for their own scenes.

#### Spectators

In a `2.5D` scene, someone the camera sees standing off the floor is a **spectator**, not a player: they fire no
interactions, have no position, and don't count in `game.players`. They keep their player number, and play again as
they step back on ([player tracking](player-tracking.md#spectators)). `modules.spectators` sets how they show, and any
scene or reset scene can override it key by key with its own `spectators`. The first active challenge with a setting
wins, over the stage's `shared` scene, the overview scene, and the game's.

```json
"spectators": {
  "show": "shown",
  "look": { "opacity": 0.3, "filter": "grayscale(calc(var(--spectator-strength) * 100%))" },
  "fade": { "to": 30 }
}
```

| Key             | Meaning                                                                                                                                                                                                                                                                                          |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `show`          | `hidden` (the default) doesn't draw spectators. `shown` draws them with their `look`.                                                                                                                                                                                                            |
| `look`          | Any of `opacity` (0–1), a CSS `filter`, and `static` (the proportion of their image made static, 0–1, as [`player-static`](special-effects.md#static) does). `--spectator-strength` (0–1) is set beside the filter, so it can follow the fade. A shown spectator's wrapper has `data-spectator`. |
| `fade`          | How the look's strength follows how far outside the floor they stand, in floor units: none at `from` (the spectator margin, 5, by default), full at `to`, eased between. Without it, the look is at full strength.                                                                               |
| `resetOnReturn` | `true` resets the scene's challenge when a spectator steps back on the floor more than 25 floor units from where they left it, so walking round the outside can't skip part of it. Off by default.                                                                                               |

The debug view draws spectators like anyone else. Demo scenes shows spectators faded and grey, and resets
"Cross the floor" if someone walks round the pits.

#### Floor-placed items

Every room's calibration differs, so items can't be hand-placed on the floor. Instead, give an item in a template
floor coordinates, and the engine places it and scales it for its distance. Floor coordinates run 0–100 across the
floor at the item's depth, and 0–100 from back to front, so every floor point can be reached in any room. A `<video>`
can be a floor item too ([Videos](videos.md#in-a-25d-scene)). [Writing a 2.5D template scene](templating.2.5D.md) lists every attribute.

| Attribute                 | Meaning                                                                                                                              | Default                                                        |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| `data-floor-y`            | How far forward the item stands: 0 at the back edge, 100 at the front. Its presence makes the item floor-placed.                     | required                                                       |
| `data-floor-x`            | Where across the floor it stands: 0 at the left edge on screen, 100 at the right, at that depth.                                     | where the layout puts it across the scene box, read as floor x |
| `data-floor-height`       | How high above the floor its anchor sits, in the same units as x, so it shrinks with distance.                                       | `0`                                                            |
| `data-floor-anchor`       | The point on the item that sits at those coordinates, in CSS `transform-origin` syntax: `center bottom`, `left center`, `40% 70%`, … | `center bottom`, the point that touches the floor              |
| `data-floor-thickness`    | The band of floor y, centred on the item, that a player must stand in for their camera interactions with it to count.                | none: interactions count from anywhere                         |
| `data-floor-rotate`       | How far the item is turned about its upright axis, in degrees: 90 faces the floor's left edge, -90 its right, 180 its back.          | `0`, facing the floor's front                                  |
| `data-floor-player-sized` | Marks an item sized for a person (a door), so it is drawn at the players' scale when calibration draws them smaller or larger.       | not player-sized: drawn as sized                               |

```html
<div id="tree" data-floor-x="20" data-floor-y="40" style="position: absolute; width: 15cqw; height: 40cqh">…</div>
```

- **Size an item as it would appear at the front edge.** The engine stands it upright on its floor point, in the
  floor's perspective, facing the floor's front edge (or turned by `data-floor-rotate`): on a floor seen at an angle,
  its foot follows the floor's slope rather than the screen's. It works out where the item's corners stand on the
  floor, raises them by their height there, and draws the item onto them with a CSS `transform` (a `matrix3d`), as
  surfaces are drawn. The layout is untouched, and the anchor stays the item's `transform-origin`, so animations and
  effects that use the `translate`, `rotate` and `scale` properties still work, and pivot on it. An item is a flat
  card: it isn't drawn shorter at the top on a floor seen steeply from above. Give an inner element any `transform`
  of its own, as placement owns the outer one's.
- **Layering.** Floor items go in `interactionTemplate`. There they sort among the players, and among each other, by
  their depth as it changes, whichever scene draws them (overview, stage or challenge), so a sliding item passes
  behind those nearer it. The validator says to move a floor item it finds in another template. Put scores, timers and
  other HUD-style text in `overlayTemplate`, which is in front of every player and floor item with no `z-index`
  needed. See [layers](#layers).
- **Nothing around it may form a stacking context.** A wrapper between a floor item and its layer with an `opacity`,
  `transform`, `filter` or the like keeps the item from sorting among the players. The validator gives an error for an
  inline style that does this, naming the element and property, and the game warns in the console of any it finds
  after rendering, from a stylesheet too. Put the property on the floor item itself. A turned or skewed wrapper also
  throws the item off its spot.
- **The back corners.** The floor narrows towards the back, so the back corners of a scene may be out of reach. Put
  anything a player must stand on onto the floor. In debug mode, what is off the floor is shaded.
- **Thickness only counts for the camera's players.** The mouse, even as feet, points at an item rather than
  standing by it.
- **In a 2D scene** the attributes do nothing, and validation warns of them. `data-depth`, which came before them,
  fails validation, naming `data-floor-y`.
- A scene's `backgroundTemplate` is laid out in the scene box, like its other templates, so a full-size background
  picture stays lined up with what is placed on it. Fill the rest of the screen with [surfaces](#floor-surfaces).

The demo's "Walk around" stage shows floor items, a mat that lights a post, and an item following a player's position.
Its pits and bridge stages show doors with thickness, standing on a floor seen at an angle, and drawn at the players'
scale.

#### Floor surfaces

A 2.5D scene fills the whole screen, whatever its shape. The scene's HTML is laid out in a **scene box** at the floor's
shape, standing on the screen's bottom edge and centred; `%`, `cqw` and `cqh` measure the scene box. Around it,
**surfaces** are drawn in the floor's perspective and reach to the screen's edges: tiles on the floor, walls around it,
backgrounds behind them, the floor background out to the horizon, and the sky. The engine works out where each
surface's four corners are on screen and draws the element's box onto them with a CSS `matrix3d`, so whatever the
element holds (colour, images, text) is drawn in perspective.

[Positions, sizes and units](positions-sizes-units.md) lists every class and attribute, and how they are measured.

```html
<div
  class="horizon-background"
  data-wall-distance="4"
  style="background: url('{{resources.sky}}') center / 100% 100%"
></div>
<div class="floor-background" style="background: url('{{resources.water}}') 0 0 / calc(var(--floor-unit) * 100)"></div>
<div class="rear-background" data-wall-distance="3" data-fill-width style="aspect-ratio: 100 / 22; …"></div>
<div class="rear-wall" data-fill-width style="aspect-ratio: 100 / 13; …"></div>
<div id="stepping-stone" data-floor-area="40 40 60 60" style="background: grey; border-radius: 45%"></div>
```

- **All optional.** Use whichever surfaces the scene needs. For a plain screen around the scene box, with no floor or
  sky, use `screen-background`. Indoors, a full-height rear wall hides the horizon, as a real room's would.
- **Height.** A wall or background stands as high as its box's shape makes it, so give it content or an `aspect-ratio`:
  a box a tenth as high as it is wide makes a wall a tenth as high as it is long. `data-floor-height` sets the height
  instead, in floor units, and `data-fill-height` stretches it up to the screen's top. A side wall's top slants, so
  `data-fill-edge` says which end reaches the top: `far` (the default) never leaves a gap, and `near` cuts off at the
  near end.
- **Width.** `data-fill-width` stretches a rear or front wall, or the rear background, to the screen's sides. Walls run
  along the floor's whole edge; a background at a distance runs to meet the others at the same distance.
- **The box.** Where the height comes from the box's shape, the box is the author's, stretched onto the surface. Where
  the engine works out the size (a set height, a fill, the floor background), it sizes the box itself and sets
  `--floor-unit` to the pixels a floor unit takes in it. Size textures with it, and repeat them, so they keep the
  floor's scale; content that overflows a set height is clipped or repeated as the box's CSS says.
- **The horizon and the floor background.** `horizon-background` stands at `data-wall-distance` (1000 by default), and
  always fills the screen above it. The floor background reaches back to the horizon in the same template, so nothing
  shows between them. Bring the horizon close, as Nanny's Magic Trifle does, to stand the sky just behind a forest.
  `data-floor-depth` lowers the floor background below the floor.
- **Distance.** `data-wall-distance` is how far beyond the floor's edge an upright surface stands, in floor units: y
  units for the rear and front, x units for the sides. Walls default to `0`, on the edge; backgrounds to `50`.
- **Which template.** The backgrounds (`screen-background`, `horizon-background`, `floor-background`, the rear, left
  and right backgrounds) and floor areas go in `backgroundTemplate`; walls and `screen-foreground` stand among the
  players, so go in `interactionTemplate`. The validator says which template to move one to.
- **Painting order**, back to front: `screen-background`, `horizon-background`, `floor-background`, the rear, left and
  right backgrounds, floor areas, then, among the players, walls, and `screen-foreground`, which covers the whole
  screen in front of the players without taking the pointer. Transparent parts of a surface show what's behind it.
- **Surfaces paint beneath the rest of their template.** An element wrapped around them is above them, but lets the
  pointer through to them, as all decoration does. A wrapper mustn't clip with `overflow: hidden`, or the surfaces stop
  at the scene box. Each scene's background template is its own stacking context, so a stage's or challenge's
  background paints over the overview's.
- **Walls among players.** The rear and side walls stand behind every player and the front wall in front of them all,
  whatever their depth. A front wall stands between the players and the camera and hides their legs, so it only really
  works as a low fence.
- **Upright means upright on screen.** That assumes the camera isn't rolled; a rolled camera makes walls lean slightly.
- **The horizon line** is where the floor's side edges meet: with the default corners it is level, near the screen's
  top. It slants if the calibration isn't symmetrical, and every upright surface and the floor background slant with
  it.
- **Standing on a floor area.** Feet interactions with a floor area (camera players and mouse-feet) count only where
  the area is drawn, as its box on screen is wider than the area, and see through whatever is drawn over it: a mat
  under a tree or a caricature still counts. A camera player must also stand on the area's part of the floor. Mouse
  moves and clicks on a floor area are hit-tested where it is drawn, as on any element.
- **Floor that holds a player up.** `data-floor-load-bearing` on a floor area says players stand on it. A player who
  falls sinks into load-bearing floor where they stand, or, standing anywhere else (a pit), drops behind the first
  load-bearing floor in front of them. The topmost area under their feet decides, so a pit laid over a load-bearing
  floor is a hole in it ([falling](special-effects.md#falling)).
- **Effects** that move or drop an item use the CSS `translate` property, which applies on top of a surface's
  `matrix3d`, so a floor area falls down the screen as other items do.
- **Validation** warns of these attributes and classes in a 2D scene, where they do nothing, and of a fill or depth
  attribute on a surface it doesn't shape.

Nanny's Magic Trifle's stepping stones cross a river that runs across the screen, with its far bank and a forest just
beyond, and the sky behind. Its title has a blurred copy of its picture as a screen background. The demo's "Walk
around" stage has a tiled floor (with a spring in it), low walls, hills across the screen, and the sky. Its "Avoid the
pits" and "Bridge across lava" stages lay their pits and bridge sections on the floor. Party games' "Ring
collection" floats rings above theirs, and its "Sliding things hero" slides waist-high shapes down rails towards the
player with `item-slide`, removing each once it passes the front with an `outOfBounds` rule.

**`avatar`** is what stands in for the player:

| `mode`       | The player plays with                                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `mouse`      | Clicks and mouse moves. The default.                                                                                                   |
| `camera`     | Their [camera](camera-mode.md) silhouette, and clicks.                                                                                 |
| `mouse-feet` | Clicks and mouse moves, and the pointer is player 1's feet: see [mouse-feet](camera-mode.md#mouse-feet). Scenes play without a camera. |

- `fallback` is the mode to use when the camera isn't available: `mouse` or `mouse-feet`. A `camera` mode with no
  fallback means the camera is required: the game can't start until the camera permission is granted. With a
  fallback, it can start without it.
- `preview` (default `true`) shows the webcam preview. It is always off unless the mode is `camera`.
- `feet` is how the pointer's feet look in `mouse-feet` mode, including as a fallback:

  | Key             | Default                    | What it sets                                                                                                                               |
  | --------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
  | `size`          | `6`                        | The footprint's diameter in floor units (in a 2D scene, % of the screen's width). A rule's `threshold` is the share of it that must be on. |
  | `color`         | `rgba(255, 255, 255, 0.6)` | The footprint's CSS colour.                                                                                                                |
  | `imageResource` | none                       | An image [resource](#resources) drawn upright, standing on the footprint, in its place.                                                    |
  | `cursor`        | `shown`                    | `hidden` hides the mouse cursor over the game while the feet show.                                                                         |

  The feet are a `.mouse-feet-avatar` element, with `data-airborne` mid-jump, so a game's stylesheets can restyle
  them: its `.mouse-feet-body` is the footprint (or the image), and `.mouse-feet-shadow` is the shadow left under a
  jump.

`mode` and `fallback` go together: a scene that sets `mode` doesn't inherit a broader `fallback`, so
`"avatar": { "mode": "camera" }` requires the camera however the game is set. `preview` and `feet` inherit on their
own, so `"avatar": { "preview": false }` keeps the broader mode. `feet` inherits key by key: the first active challenge
with a `feet` setting, over the stage's `shared` scene's, the overview scene's and the game's, so a challenge can change
the colour and keep the game's size.

The avatar resolves most specific first:

1. Mode: the strongest mode any active challenge sets, `camera` before `mouse-feet` before `mouse`. Preview: any
   active challenge that turns it on, otherwise any that turns it off.
2. Otherwise, the open stage's `shared` scene.
3. Otherwise, the overview scene.
4. Otherwise, the game's `modules`.
5. Otherwise, the default: the mouse, preview on.

`modules.avatar` replaced `modules.camera`. Game data that still uses `camera` fails validation and loading, naming
`avatar` and the rewrite: `requirement: "required"` is `mode: "camera"` with no fallback, `"enabled"` is
`mode: "camera", fallback: "mouse"`, and `false` is `mode: "mouse"`. See [camera mode](camera-mode.md) for what the
player sees and how the settings behave in practice.

### Caricatures

A caricature is a figure made of several images, which speaks: while its sound plays, the top of its head flaps and
its arms jerk about the shoulder. It is a `div` with `data-caricature` and an `id`, and its parts are its children,
each with a `data-role`:

```html
<div
  id="alien"
  data-caricature
  data-floor-x="50"
  data-floor-y="40"
  data-floor-player-sized
  style="height: calc(1cqw * {{scale.person}} * 2 / 3)"
>
  <img data-role="torso" src="{{resources.alien-torso}}" alt="" />
  <img
    data-role="head-bottom"
    src="{{resources.alien-head-bottom}}"
    alt=""
    data-attach="torso top"
    data-offset="0 -24"
  />
  <img
    data-role="head-top"
    src="{{resources.alien-head-top}}"
    alt=""
    data-attach="head-bottom top"
    data-offset="0 -2"
  />
  <img data-role="arm" src="{{resources.alien-arm}}" alt="" data-attach="torso left" data-offset="-18 3" />
  <img data-role="arm" src="{{resources.alien-arm}}" alt="" data-attach="torso right" data-offset="17 3" data-mirror />
  <img data-role="leg" src="{{resources.alien-legs}}" alt="" data-attach="torso bottom" data-offset="0 28" />
</div>
```

| Attribute                       | On     | Meaning                                                                                                                                                                                                                              |
| ------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `data-caricature`               | figure | Makes it a caricature. Give it an `id`, which rules use, and which keeps it through re-renders.                                                                                                                                      |
| `data-role`                     | part   | `head-top` (flaps as it speaks), `arm` (jerks as it speaks), or `head-bottom`, `torso`, `leg` (keep still). Any number of each.                                                                                                      |
| `data-attach="<target> <edge>"` | part   | Stands the part against an edge (`top`, `bottom`, `left` or `right`) of another part: a role only one part has, or `#id`. Its opposite edge meets that edge, centred on the top and bottom, top-aligned on the sides (the shoulder). |
| `data-offset="x y"`             | part   | Nudges it from there, in the images' own pixels. Default `0 0`.                                                                                                                                                                      |
| `data-mirror`                   | part   | Draws it flipped left to right, eg. the same arm image on both sides.                                                                                                                                                                |
| `data-quiet-threshold`          | figure | The level, in dBFS RMS, below which its sound counts as quiet. Default `-40`.                                                                                                                                                        |
| `data-quiet-ms`                 | figure | How long its sound must stay quiet before its mouth shuts and its arms rest (`data-quiet` is set). It moves again the moment the sound is louder. Default `400`.                                                                     |
| `data-bounce-factor`            | figure | The chance, 0 to 1, of a small hop to one side as it starts moving, and after each `data-bounce-every-ms` of moving. Hops go left, then back. Default `0`.                                                                           |
| `data-bounce-every-ms`          | figure | The time between bounce chances. Default `2000`.                                                                                                                                                                                     |
| `data-lean-factor`              | figure | The chance, 0 to 1, of a jerk to a random lean of up to 10° either way, about its feet, as it starts moving and after each `data-lean-every-ms` of moving. It starts upright, and straightens as it stops speaking. Default `0`.     |
| `data-lean-every-ms`            | figure | The time between lean chances. Default `1000`.                                                                                                                                                                                       |
| `data-talk-animation-mirror`    | figure | Hinges each flap of the head on a side chosen at random, not always the left.                                                                                                                                                        |

Exactly one part has no `data-attach`: the one the others hang from, usually the torso. Each part turns about where it
attaches, so arms pivot at the shoulder. The parts are laid out from the images' natural sizes, as they load, and
sized in percent of the figure, which takes their shape (`aspect-ratio`). So size the figure with one CSS `height` (or
`width`), as any element, and its parts follow. The template checks report a role, an attachment or an offset that
can't work, and a caricature without an `id`.

The figure is otherwise an ordinary element. With `data-floor-y` it is a [floor item](#floor-placed-items), placed,
scaled and sorted by depth, and [effects](special-effects.md) and `item-slide` move it as a whole. In a 2D scene,
position it with CSS.

These actions make it speak:

```json
{ "speak": "#alien", "audio": "alien-talking" }
{ "pauseSpeaking": "#alien" }
{ "resumeSpeaking": "#alien" }
{ "stopSpeaking": "#alien" }
```

- **`speak`** sets `data-speaking` on the caricatures its selector matches, or the one the rule fired for (`"event"`).
  - With `audio`, a sound resource, it plays that once and they stop as it ends (or fails to play), and so does the
    action. `audioStart` and `audioStop`, in seconds, say only that part of it, so one recording can hold many lines:
    `{ "speak": "#alien", "audio": "alien-lines", "audioStart": 3, "audioStop": 5.5 }`. Without `audio`, they speak until `stopSpeaking`, and the action ends at once.
  - A caricature already speaking is left as it is, so a rule that fires again while it talks (a player stepping
    back onto its mat) doesn't start it over.
  - With `clue`, a [clue scroll](#clue-scrolls) shows once they have said `audio` right to its end (or `audioStop`):
    not if they are stopped first or the sound fails. Without `audio`, it shows as they start.
  - It hides the clue scroll showing, as it starts.
- **`stopSpeaking`** stops them, and their sound, at once. The parts go back to rest, and the `speak` it cut short
  ends.
- **`pauseSpeaking`** pauses them, and their sound: `data-speaking` becomes `"paused"`, and the parts rest. **`resumeSpeaking`**
  carries on from where it paused. Both end at once, and do nothing to a caricature that isn't speaking (or, for
  `pauseSpeaking`, is already paused); the `speak` ends once its sound does.
- A caricature stops speaking, paused or not, as it leaves the page, or its scene closes. Caricatures that start speaking together share
  their sound, so stopping one stops it for all of them.
- It moves (its head flaps and its arms jerk) while it speaks, unpaused, and its sound isn't quiet. A speech without
  `audio` is never quiet. The engine works out when the sound is quiet from the sound file itself, so it plays as
  any other sound.
- With reduced motion, the head flaps but the arms keep still, and it neither hops nor leans.

The engine animates only the parts, so a game's stylesheet can move the figure itself while it speaks, with
`[data-speaking]` and any property but `transform`, which floor placement sets: Unicornica's finale dancers bounce
with `translate`.

The rules demo's Caricature stage has an alien who talks while a player stands on the mat at its feet.

`scripts/unicornica/cut-sprites.sh <sheets-dir> <out-dir>` cuts Unicornica's sprite sheets into parts with
ImageMagick: each separate shape on a sheet's transparent background is one part, named by where it lies (the top
shape is `head-top`, and so on). It prints each part's box on the sheet, to work out its `data-offset` from.
`scripts/unicornica/cut-crumbles.py` does the same for the wizard's three parts, with Pillow, and closes the hand-cut
gap above his jaw. `scripts/unicornica/voices.sh <recordings-dir> <out-dir>` trims the creatures' recordings of the
silence at either end and makes them MP3.

### Clue scrolls

A clue scroll is a short version of a clue a character gave, on a strip of old paper at the top of the screen, over
the scene. It fades in, then its text appears character by character (at once, with reduced motion). It goes when the
operator dismisses it, a caricature starts speaking, another clue replaces it, `timeoutMs` passes, or its scene ends.

```json
{ "clue": { "name": "Puppycorn", "text": "Up the stairs, go take a peek,\nWhere the ceiling's slanty, there's a box to seek!" } }
{ "dismissClue": true }
```

| Field        | Meaning                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------- |
| `name`       | A short name, which the HUD lists it by. A clue shown again under the same name replaces it in the list. |
| `text`       | What it says: room for two short lines, the second after a `\n`.                                         |
| `sound?`     | A sound resource to play as it appears. It stops if the scene ends first.                                |
| `timeoutMs?` | Milliseconds until it goes by itself. Without it, it stays.                                              |

The same fields go in a [`speak`](#caricatures)'s `clue`, to show it once the speech has been said. Both actions end
at once. Only one clue shows at a time.

In the HUD menu, **Clue scrolls** lists the clues the scene has shown in this run, each name once. **Show clue** shows
the chosen one again (with its sound), and **Dismiss clue** hides the one showing. The list empties as the scene ends.

### Rules and state

Every component can keep its own **state**, and change it, or act on the game, with **rules**. Rules are data:
templates only render the state, and no game script ever runs. The `rules-demo` game in
`public/games/rules-demo.json` (templates in `public/games/rules-demo/`) is a working example of everything here.

```json
"component": {
  "type": "template",
  "data": {},
  "initialState": { "position": 1 },
  "rules": [
    {
      "on": { "interact": ["click", "hand-enter"], "target": "#switch" },
      "do": [{ "set": { "position": "if state.position == 1 then 2 else 1" } }]
    }
  ]
}
```

```handlebars
<div id="switch" class="switch position-{{state.position}}"></div>
```

#### State

- A scene starts from its `initialState` (or `{}`), and templates, styles and rules see it as `state`.
- State is kept for the life of the game, so it survives the scene being hidden and shown again.
- With `saveState: true` on the component, it is also saved with the player's progress, so it survives a reload
  (the rules demo's overview keeps its lit candles this way). Without it, a reload starts the scene from
  `initialState` again. Progress is written when the browser is idle, so state can change many times a second.
- With `resetStateOnShow: true`, it returns to `initialState` each time the scene is shown.
- Resetting a challenge (the `resetChallenge` action) resets the state of that challenge's scenes. A New game
  from the landing page clears everything.
- A reset also rebuilds the scene's templates, restarts its timers and fires its `start` rules again: see
  [ending with the scene](special-effects.md#ending-with-the-scene).
- Each scene has its own state. Scenes can't share state yet.

#### Reset scenes

A scene can have a `resetScene`, shown in its place until one of the reset scene's rules runs
`{ "finishReset": true }`. Use it to get players ready, eg. "return to the start" before a floor of pits appears, or
a countdown before balloons fall. Until then, the scene's own rules, timers and `start` wait.

```json
"resetScene": {
  "showOn": "every-show",
  "component": {
    "type": "template",
    "initialState": { "count": 3 },
    "rules": [
      { "on": { "every": 1000 }, "do": [{ "set": { "count": "state.count - 1" } }] },
      { "on": { "after": 3000 }, "do": [{ "finishReset": true }] }
    ],
    "overlayTemplate": { "sourceType": "relative", "templateSource": "my-game/countdown.html" }
  }
}
```

- `showOn` is `first-show` (the default: once, until the reset scene is finished) or `every-show` (each time
  the scene is shown).
- `resetChallenge` shows the challenge's reset scenes again, and so does reloading the game: whether a reset
  scene is finished is never saved.
- A reset scene's state starts from its `initialState` each time it is shown.
- It inherits the scene's `scene` and `avatar` settings, and may override them with its own.
- A reset scene can have a reset scene of its own, shown first.
- Scenes can share one reset scene: define it by name in the game's `resetScenes`, and give the name as each scene's
  `resetScene`. A name the game doesn't define stops the game loading, naming the scene that uses it. The Demo scenes
  game shares one this way: a grid reset, where the player stands on Start, then watches a 3-2-1 countdown.

```json
"resetScenes": {
  "start": { "showOn": "every-show", "component": { "type": "template", "rules": [] } }
},
```

```json
"resetScene": "start"
```

- Revealing the scene fades, like any scene change. Camera interactions pause during the fade. Once it is over, a
  player (or the mouse) already on one of the revealed scene's elements enters it, as if they had just arrived.

#### Rules

[Rules](rules.md) lists every trigger and action in one place.

A rule has a trigger (`on`), an optional condition (`if`, an expression), and actions (`do`), started in order, all
at once. To run actions one after another, put them in a [series](#series-and-parallel-groups).
Rules on scenes that aren't showing do nothing. An overview scene counts as showing only while no stage is
open. Videos have their own trigger (`passes`) and actions (`play`, `pause`, `resume`, `seek`, `load`, `unload`): see
[Videos](videos.md#video-state-for-rules-and-templates).

| Trigger                                                      | Fires                                                                                                                                                                                         |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{ "interact": …, "target": "<selector>", "holdMs"?: <ms> }` | When any player (or the mouse) interacts with an element matching the selector; with `holdMs`, once they have stayed that long. `jump` alone may leave out `target`, to fire on every landing |
| `{ "effectEnd": "<effect>", "target"?: "<selector>" }`       | When an [effect](special-effects.md#effect-end-trigger) finishes                                                                                                                              |
| `{ "animationEnd": "<name>", "target": "<selector>" }`       | When a CSS animation with that name ends on a matching element                                                                                                                                |
| `{ "transitionEnd": "<property>", "target": "<selector>" }`  | When a CSS transition of that property ends on a matching element                                                                                                                             |
| `{ "when": "<expression>", "forMs"?: <ms> }`                 | When the expression turns from false to true, after any change; with `forMs`, once it has stayed true that long                                                                               |
| `{ "every": <ms or expression> }`                            | Repeatedly while the scene shows; an expression is worked out again each time                                                                                                                 |
| `{ "after": <ms or expression> }`                            | Once, that long after the scene is shown and its templates have rendered                                                                                                                      |
| `{ "start": true }`                                          | When the scene is shown, once its templates have rendered                                                                                                                                     |
| `{ "actionStart": "<name>" }`                                | When a [named action](#named-actions-and-raised-events) starts, in any shown scene                                                                                                            |
| `{ "actionEnd": "<name>", "target"?: "<selector>" }`         | When a [named action](#named-actions-and-raised-events) ends, in any shown scene; with `target`, only if the element it ended with matches                                                    |
| `{ "raised": "<name>" }`                                     | When a `raise` action raises the event, in any shown scene                                                                                                                                    |
| `{ "video": "<selector>", "passes": <seconds> }`             | Each time the [video](videos.md#triggers) plays or jumps forward past that point                                                                                                              |
| `{ "manual": "<id>" }`                                       | When the games master fires one of the scene's [`manualTriggers`](rules.md#manual-triggers) from the HUD menu                                                                                 |

| Action                                                                   | Does                                                                                                                                                                                     |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{ "set": { "key": "<expr>" }`                                           | Sets state keys to expressions' values, all worked out from the state before the action                                                                                                  |
| `{ "resetState": true }`                                                 | Returns the scene's state to `initialState`                                                                                                                                              |
| `{ "completeChallenge": true }`                                          | Solves this scene's challenge, as a correct answer does (challenge scenes only)                                                                                                          |
| `{ "answer": "<expression>" }`                                           | Submits the expression's value as an answer to this scene's challenge (challenge scenes only)                                                                                            |
| `{ "resetChallenge": true }`                                             | Makes this scene's challenge unsolved again, and resets its scenes' state (challenge scenes only)                                                                                        |
| `{ "enterStage": "<stage id>" }`                                         | Opens a stage, unless it is locked or completed                                                                                                                                          |
| `{ "finishReset": true }`                                                | Reveals the scene this reset scene stands in for (reset scenes only)                                                                                                                     |
| `{ "sound": "<resource>" }`                                              | Plays a sound resource                                                                                                                                                                   |
| `{ "reward": { "animation", "particleCount"? }, "target"?, "players"? }` | Shows a [partycles](https://www.npmjs.com/package/partycles) celebration, like the stage [reward](#reward), from the middle of the game or [what it targets](special-effects.md#rewards) |
| `{ "effect": "<effect>", … }`                                            | Runs a [special effect](special-effects.md) on elements or players                                                                                                                       |
| `{ "spawn": "<template selector>", "into": "<selector>" }`               | Adds a copy of a `<template>`'s element to an element of the scene ([spawn and despawn](#spawn-and-despawn))                                                                             |
| `{ "despawn": "<selector>" }`                                            | Removes the spawned copies the selector matches                                                                                                                                          |
| `{ "raise": "<name>" }`                                                  | Raises a named event, for `raised` rules in every shown scene                                                                                                                            |
| `{ "series": [ … ] }`                                                    | Runs its actions one after another ([groups](#series-and-parallel-groups))                                                                                                               |
| `{ "parallel": [ … ] }`                                                  | Runs its actions together, ending with the last                                                                                                                                          |
| `{ "play": "<selector>", "from"?: <s> }`                                 | Plays [videos](videos.md#actions), ending when they reach their end; `pause`, `resume` and `seek` (`to`, `skipPasses`) are the others                                                    |
| `{ "load": "<resource>" }`                                               | Downloads a [resource](videos.md#resources-and-caching) into the cache; `unload` lets go of it                                                                                           |

Every action can have a [`delayMs`](special-effects.md#delay), and a [`name`](#named-actions-and-raised-events).

- Selectors are any CSS selector (`#door`, `.pit`, `.door:not(.open)`), matched inside the scene's own
  templates. A click fires the rules whose selector matches the clicked element or its nearest matching ancestor.
- What already holds when a scene is shown, or starts again after a reset, counts. A `when` already true fires
  then (a `forMs` counts from then), and a player, the mouse-feet or a resting mouse pointer already on an element
  enters it. So a scene that resets itself on an `-enter` needs a reset scene to move the player away first, or the
  loop guard stops it.
- A `set` can make a `when` fire, which can `set` again. A chain of more than 10 rounds is logged, naming the
  rules, and stopped.
- `every` waits at least 50 ms between firings.
- In a plain `do` list, `sound` and `reward` don't hold anything up: the rule's other actions apply at once, and
  sounds and rewards from the same rule start together (or after their own `delayMs`), carrying on even if their
  scene closes or resets, unless a `sound` has `"stopWithScene": true`: it then stops as its scene closes. Leave it off
  a fanfare played as a challenge completes. To wait for one, put it in a [series](#series-and-parallel-groups). Each plays once,
  unless it has `"loop": true`. Sounds play at full volume, unless fading. With reduced motion, rewards aren't shown but sounds still play. A reload drops effects
  still waiting to play.
- `"start"` and `"stop"` on a `sound` play only that part of it, in seconds; it ends at `stop`. So one resource can
  hold several clips: `{ "sound": "voices", "start": 4.5, "stop": 7 }`.
- `{ "stopSound": "voices" }` stops the sounds rules are playing from that resource, at once; each one's action ends,
  so a series waiting on it carries on. With `"fadeMs"`, each falls silent over that many milliseconds first, and its
  action ends once it has. A fade finishes even if its scene closes meanwhile, so a scene's music can fade out
  through the transition to the next.
- `"loop": true` plays the whole sound over and over (so it can't have a `start` or `stop`), until a `stopSound`, or
  its scene closing with `stopWithScene`, stops it. Its action doesn't end until then. `"fadeInMs"` makes any sound
  rise from silence over that many milliseconds: `{ "sound": "rocket", "loop": true, "fadeInMs": 2000 }`.
- Closing the game stops every sound it is playing, music included, and drops those still waiting on a `delayMs`.
- `holdMs` and `forMs` restart from zero if the player moves away, or the expression turns false, before the time
  is up. `holdMs` works only with `-enter` interactions.
- Everything is checked when the game loads: an expression that doesn't parse, an invalid selector, a negative
  duration, a challenge action outside a challenge scene, `enterStage` to a stage the game doesn't have, a `start`
  rule that resets its own scene (even from inside a group), an `"event"` target on a rule that fires for no element,
  a mistake in an [effect](special-effects.md) or a [manual trigger](rules.md#manual-triggers), a rule that no avatar
  mode the scene can have would fire, a `holdMs` on an interaction that isn't an `-enter`, `finishReset` outside a
  reset scene, a `sound` naming a resource the game doesn't have, or an old name (an interaction, eg. `hand`, now
  `hand-enter`, or a layer class, `.display-background`, now `.scene-background`; `.scene-foreground` is gone) stops the game loading, with a
  message naming the scene and rule. A selector that matches nothing in the scene is a console warning (except in a
  scene that spawns, whose elements come and go; its `spawn` and `into` are still checked). So is an `actionStart` or
  `actionEnd` naming no action in the game, or a `raised` naming an event nothing raises.

#### The `event` target

A `target` (or `despawn`, or `into`) of `"event"` means the element the rule fired for: the one clicked, entered,
animated or spawned, as `event.id` names it. So one rule can act on whichever of many copies fired it, as Jump and
duck's do. A `reward`'s `target` can be `"event"` too, to burst from that element. It needs an element with an `id`: a rule with none logs an error, and the action ends at once. A `start`,
`every`, `after` or `when` rule, or a `qr` rule that `appear`s or `disappear`s, fires for no element, so `"event"` there
stops the game loading.

#### Named actions and raised events

Any action can have a `name`. Rules in every shown scene can then follow it: `actionStart` fires as it starts (after
its own `delayMs`), and `actionEnd` as it ends. Each action ends:

| Action                                                                                                     | Ends                                                                                            |
| ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `set`, `resetState`, `answer`, `completeChallenge`, `resetChallenge`, `enterStage`, `finishReset`, `raise` | At once                                                                                         |
| `sound`                                                                                                    | Once it has played (to its `stop`), been stopped, or failed to; a `loop` only once stopped      |
| `stopSound`                                                                                                | At once                                                                                         |
| `reward`                                                                                                   | Once its burst is over (2.5 s at most), or at once with reduced motion, as it isn't shown       |
| `effect`                                                                                                   | Once it finishes, or is stopped, on its first element; at once if it found nothing to play on   |
| `spawn`                                                                                                    | Once its copy is in place; `actionEnd` gets the copy as `event`, and its `target` filters on it |
| `despawn`                                                                                                  | At once                                                                                         |
| `speak`                                                                                                    | Once its `audio` has played, or failed to, or it is stopped; at once without `audio`            |
| `stopSpeaking`, `pauseSpeaking`, `resumeSpeaking`                                                          | At once                                                                                         |
| `series`, `parallel`                                                                                       | Once the last of its actions has ended                                                          |

An indefinite effect ends when it is stopped. An action that can't happen (eg. a time that doesn't work out) is
logged and ends at once. One whose scene closes or resets first is dropped, and doesn't end. `actionEnd`'s `event` is
the one the action's rule fired with, except as above, and for an effect, which gives the element it ended on.

`{ "raise": "<name>" }` fires the `raised` rules naming it in every shown scene, with the raising rule's `event`. A
stage's shared scene and its challenges can signal each other this way. Events carry no data of their own: share
values through state. Named starts, ends and raised events that set each other off more than 10 deep are logged and
stopped.

#### Series and parallel groups

`{ "series": [ … ] }` runs its actions one after another: each starts when the one before it has ended, and the
series ends with the last. `{ "parallel": [ … ] }` starts its actions together, and ends when the last has ended. A
plain `do` list is parallel, though nothing waits on it. Groups are actions, so they nest, and can have a `name` and
a `delayMs`. A `delayMs` inside a group waits from when its action's turn comes.

```json
{
  "series": [
    { "effect": "player-fall", "durationMs": 1000 },
    { "resetChallenge": true, "delayMs": 500 }
  ]
}
```

falls, then resets the challenge half a second after the fall has ended, however long it takes. If the group's
scene closes or resets part way, the rest of it is dropped.

#### Spawn and despawn

`{ "spawn": "<template selector>", "into": "<selector>" }` adds a copy of a `<template>` element's content (its first
element) at the end of the element `into` matches, in the scene's own templates. So any number of copies can be on
screen at once.

- The template is rendered with the rest of its scene, so Handlebars in it (eg.
  `{{#if state.high}}jd-bat{{else}}jd-snowball{{/if}}`) follows the state, including a `set` earlier in the same rule.
- Each copy gets an `id`, `<template id>-<n>`, unless its markup gives one. Rules, effects, the camera and the mouse
  find copies by selector, like any other element. Copies survive their template re-rendering around them.
- A named spawn's `actionEnd` gives the copy as `event`, so a rule can start an effect on `"event"`: the copy that
  has just arrived. `actionEnd`'s `target` picks copies by selector, eg. `.jd-bat`.
- `{ "despawn": "<selector>" }` removes the copies the selector matches, or that hold an element it matches; elements
  in no copy stay. Use `"event"` to remove the copy a rule fired for, eg. on its `effectEnd` once it has left the
  scene, or when a player touches one of its parts.
- Copies go when their scene closes or resets, and aren't saved.
- A scene holds at most 100 copies at once: past that, a spawn is logged, once a run, and skipped.
- A `spawn` whose template isn't a `<template>`, or whose `into` matches nothing, is a console warning.

#### Expressions

Conditions, `set` values, answers and times are short [filtrex](filtrex.md) expressions, eg.
`state.score + 1`, `state.score >= data.target`, `if state.position == 1 then 2 else 1`, `not state.popping`.
Times are `every`, `after`, and any action's `delayMs`, and an effect's `durationMs` and `cycleMs` (see
[special effects](special-effects.md#common-properties)). They see:

| Name    | What it is                                                                                                                                                                                                                                                                                     |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `state` | This scene's state                                                                                                                                                                                                                                                                             |
| `data`  | The component's `data`, as authored                                                                                                                                                                                                                                                            |
| `game`  | The game's progress: `id`, `title`, `config`, `stages` (each with `id`, `availability`, `completion` and `challenges`), and `current`; and what the camera sees, such as `players` and [`qr`](camera-mode.md#qr-codes); and the [`weather`](weather.md#reading-the-weather) on screen, by type |
| `event` | For element triggers: the matched element's `id` (empty if it has none), the `interaction`, and the `player`'s number; for [QR triggers](rules.md#qr-triggers), `qr`                                                                                                                           |

Besides filtrex's own functions (`abs`, `ceil`, `floor`, `log`, `max`, `min`, `round`, `sqrt`, `exists`, `empty`),
an expression can call `random(min, max)`: a number picked evenly from `min` up to (not including) `max`, different
each time it is worked out. `floor(random(0, 3))` is a whole number from 0 to 2. Bounds that aren't two numbers in
order are logged, and the expression has no value. Validation only checks that expressions parse, so it allows
`random` anywhere, though in a `when` it makes the rule fire unpredictably.

See [how filtrex works](filtrex.md) for the syntax and why it is safe.

#### Interactions

| Interaction                                                    | The player does                                                               |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `click`                                                        | Clicks the element, or focuses it and presses Enter/Space                     |
| `mouse-enter`                                                  | Moves the mouse onto the element, or the element moves under the pointer      |
| `mouse-exit`                                                   | Moves the mouse off the element, or the element moves out from under it       |
| `hand-enter`                                                   | Puts either hand over the element                                             |
| `foot-enter`                                                   | Puts either foot over the element                                             |
| `head-enter`                                                   | Puts their head over the element                                              |
| `body-enter`                                                   | Covers the element with their whole silhouette                                |
| `any-enter`                                                    | Covers it with any single body part                                           |
| `hand-exit`, `foot-exit`, `head-exit`, `body-exit`, `any-exit` | Stops doing the matching `-enter`, or leaves the camera's view while doing it |
| `jump`                                                         | Jumps up from the element and lands back on it                                |
| `jump-from`                                                    | Jumps from the element, landing anywhere                                      |
| `jump-onto`                                                    | Jumps onto the element, from anywhere                                         |
| `near-enter`                                                   | Comes within `within` of the element                                          |
| `near-exit`                                                    | Leaves that range, or the camera's view while in it                           |

`interact` takes one interaction or a list. Moving the mouse between an element's own parts neither enters nor leaves
it. `mouse-enter` is a good mouse stand-in for walking onto something with the camera (Jump and duck pairs it with
`body-enter` and `head-enter`), though a `mouse-feet` fallback, as in the demo's floor stages, needs only `foot-enter`; pair it with `click` where keyboard players need a way in too. `threshold` is the fraction of the body part that must be inside the
element (0–1, default `1`). Interactions fire once per approach, and re-arm when the player moves away. An `-exit`
fires only after its `-enter` has fired, so pair them (eg. `["hand-exit", "mouse-exit"]` to undo
`["hand-enter", "mouse-enter"]`). The monitor
is described under [how interactions work](camera-mode.md#how-interactions-work), and jumps under
[jumps](camera-mode.md#jumps). Jump interactions fire as the player lands.

`near-enter` and `near-exit` need `within`: how close counts as near, from the centre of the element to the closest
part of the player's silhouette, as a % of the scene's width. So it is a circle on screen whatever the scene's
shape, and it works from behind, where key points may not be found. It follows `visionStableFrames`, and a player
already in range when a scene appears enters it. `holdMs` works with `near-enter`, and `threshold` and
`includeCovered` don't apply. There's no mouse equivalent, though a rule can use `mouse-enter` as well.

A rule whose interactions no avatar mode the scene can have would fire is an error: a `hand-enter` rule on a scene
that is only ever `mouse` or `mouse-feet`, say. A `camera` mode with a fallback counts as both, so its scene can have
camera rules for when there is a camera. In `mouse-feet` the pointer fires `foot-enter`, `foot-exit`, `any-enter`,
`any-exit` and the jumps, as player 1. Effects that act on players need a scene that can be in `camera` mode.

#### What can be clicked or touched

Scenes let the pointer through, to whatever is beneath, except where something takes it, with its children:

- controls: buttons, links, inputs, selects, text areas, `role="button"` and `data-camera-press`;
- a dialog's or scroll's box;
- whatever the title scene draws, as a click on it leaves the title;
- the elements the shown scenes' interact rules target;
- anything with the `takesClicks` class.

So decoration never covers what's beneath it. An element that takes the pointer covers what's beneath it: that gets
neither the click nor the camera's touch, unless its rule sets `"includeCovered": true` (camera and mouse-feet
interactions only). Give decoration `takesClicks` to make it block the pointer. A floor area is the exception: feet
see through whatever is drawn over it ([floor surfaces](#floor-surfaces)). The old `noClicks` and `childClicksOnly`
classes are no longer needed, and the validator warns of them.

#### Elements that animate or keep state

Templates are patched in place when state changes, rather than replaced, so CSS transitions and animations carry
on, until the scene [resets](special-effects.md#ending-with-the-scene). An element is matched to its previous self by `id`, so give an `id` to anything that animates or that the
camera tracks. Changing an element's `id` (eg. `balloon-{{state.balloonIndex}}`) makes a new element, which restarts its
animations: a simple way to replace one. To have any number at once, [spawn](#spawn-and-despawn) copies instead.

### Layers

Every scene, 2D or 2.5D, draws into three layers, each from a template of its own: `backgroundTemplate`,
`interactionTemplate` and `overlayTemplate`. Each layer spans the scenes shown, painting the overview's template
(while no stage is open, or behind a stage that sets `showOverview`), then the open stage's `shared` scene's, then the
active challenges', side by side. Everything else on screen is the engine's. From back to front:

| #   | Layer                   | Holds                                                                                                                                                          | Sorting and behaviour                                                                                                                                                                             |
| --- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **`scene-background`**  | `backgroundTemplate`: what never comes in front of anything, such as a backdrop picture, the background surfaces and the floor areas.                          | Not sorted by depth: surfaces paint back to front by class, beneath the rest of their template. Feet reach its floor areas through whatever stands above them.                                    |
| 2   | **`scene-interaction`** | `interactionTemplate`: what stands on the floor (floor items, caricatures, walls) and `screen-foreground`; spawned items, the players and the weather's bands. | One stacking context, sorted by depth in 2.5D. The rear and side walls stand behind every player; the front wall, `screen-foreground` and the weather in front of the floor in front of them all. |
| 3   | **Scene-wide weather**  | Darkness, the lightning flash and the fog of war.                                                                                                              | Over the whole picture, players included, but never over the overlay.                                                                                                                             |
| 4   | **`scene-overlay`**     | `overlayTemplate`: HUD-style content such as scores, timers, hints and labels; dialogs and scrolls.                                                            | Not sorted, and nothing in it is placed on the floor. In front of every player and all weather, so a camera player can't stand in front of a dialog, though their hands can still press it.       |
| 5   | **QR codes**            | Code outlines, and elements placed on codes.                                                                                                                   | Hidden while a dialog or scroll shows; scanning carries on, so codes still count.                                                                                                                 |
| 6   | **Camera preview**      | The small webcam preview, when shown.                                                                                                                          | Above all scene content.                                                                                                                                                                          |
| 7   | **Hand markers**        | A circle on each tracked hand while there's a button to press.                                                                                                 | Above dialogs, so players see where their hands are.                                                                                                                                              |
| 8   | **Transition covers**   | The covers and copies a [scene transition](videos.md#scene-transitions) paints over the outgoing scene.                                                        | Hide everything beneath them, players and dialogs included.                                                                                                                                       |
| 9   | **Debug overlay**       | Player outlines, the floor's corners and crop.                                                                                                                 |                                                                                                                                                                                                   |
| 10  | **Loading bar**         | Progress while a game loads.                                                                                                                                   |                                                                                                                                                                                                   |
| 11  | **Game HUD**            | The HUD's controls, and the panel to type QR codes in.                                                                                                         |                                                                                                                                                                                                   |

Each layer has a place of its own, `LAYER_ORDER` in `src/components/core/layout/LayerOrder.ts`, so their order never
depends on where they sit in the page. The battery and wake-lock notices are over the whole page, outside the game.

- **No z-index ranges to know.** Floor items sort among the players by depth, and HUD-style content is in front of them
  in the overlay. In 2D, `scene-interaction` isn't sorted: its content sits behind the players, unless given a
  `z-index` of its own.
- **Which template.** In a scene that can show in 2.5D, the validator gives an error for a floor item (`data-floor-y`),
  wall or `screen-foreground` outside `interactionTemplate`, and for a floor area or background surface outside
  `backgroundTemplate`, saying which template to move it to. In 2D, they do nothing, and the validator warns of them.
- **What a background can hide.** A stage's or challenge's opaque background hides only the backgrounds beneath it,
  not the overview's or stage's interaction or overlay content. A stage that should hide the overview doesn't set
  `showOverview`.
- **Transitions** copy the whole scene, all three layers of every scene shown, and always hide the players with the
  rest of it.

The active challenges are the first chunk of `challengeChunking` challenges that still has one unsolved. They sit side by side.
At most one challenge in a chunk may turn the camera on (its scenes' `avatar` mode or fallback is `camera`); the game
refuses to load otherwise, naming the two. Challenges in a chunk of more than one must also be 2D, as in 2.5D they
would split one floor between them: give each challenge's scene `"scene": "2D"` when the stage, overview or game is
2.5D. The game refuses to load otherwise, naming the challenge. The camera is on while a chunk with such a challenge shows, for every
challenge in it, and follows the next chunk's setting when that one shows.

A dialog or scroll draws its image and its text together in `scene-overlay`, in front of its own `overlayTemplate`,
with nothing between them, so it is always in front of the players.

With the camera on, a player turns a dialog's pages by holding a hand over its arrow for a second: a ring round the
arrow fills as they hold, and each tracked hand shows as a small circle while there is something to press. Any element
with `data-camera-press` is pressed (clicked) the same way, after the milliseconds it gives (`data-camera-press="500"`),
or a second. A typed answer still needs the keyboard, and the game warns as it loads of one in a scene the camera can
be on for. Rules that follow the mouse entering or leaving elements see an element move under a still pointer in a
dialog, as in a template scene.

### Components

Every component type carries `data`, a free-form object that templates see as `data` (and `componentData`), optional [state and rules](#rules-and-state), and a template for each of its [layers](#layers), each a `GameSceneTemplateSourceData` (see [Templating](#templating)) and each optional:

- `backgroundTemplate`: `scene-background`, the backdrop and the floor's surfaces and areas.
- `interactionTemplate`: `scene-interaction`, what stands among the players.
- `overlayTemplate`: `scene-overlay`, HUD-style content in front of them.

Each template fills the space its scene has: the scene box, in 2.5D. There are no style fields: put a background colour or image on a full-size element in `backgroundTemplate`. The old fields are errors that say what to do instead: `foregroundTemplate` (split it between `interactionTemplate` and `overlayTemplate`), `backgroundStyle`, `foregroundStyle`, `backgroundTemplateStyle` and `foregroundTemplateStyle`.

Don't mix a CSS shorthand with its own longhands in one style object, such as `gameContainerStyle`, eg. `background` with `backgroundImage`. When the style changes, React can drop the longhands while the shorthand stays, so an image can vanish or a size reset. Either use only the longhand you meant (`"backgroundColor": "black"`), or put everything in the shorthand (`"background": "black url(…) center / cover"`). The validator warns about any style, anywhere in the data, that mixes them.

The **`template`** type renders those templates and nothing more. The **`dialog`** and **`scroll`** types show paged text on an image. Each entry in their `contents[]` is one page, with:

- `text`
- `showInput` and `label`: an answer box that checks the challenge's solution as the player types
- `media`: a `GameSceneMediaData` audio clip, with optional `stillImageResource` and `motionImageResource` images that play and stop it, and an `audioDescription` for screen readers (default "audio")

A dialog or scroll shows the page text one paragraph per line, in a box in `scene-overlay`; its templates draw in their layers as a template scene's do. The text scrolls if it doesn't fit, and the page's audio, answer box and page arrows stay in view below it.

A **`dialog`** draws its pages on the game's own image:

- `imageResource`: the resource name of the background image. The image is scaled up or down to the largest size that fits the scene, keeping its shape. The dialog works this out from the image itself, so it needs no size information. Without an image, the dialog fills its scene.
- `imageMargins`: `{ top?, right?, bottom?, left? }`, how far the text sits in from each edge of the image, as CSS percentages of the image's height (`top`, `bottom`) or width (`left`, `right`). Use them to keep text off transparent or decorative edges. Each defaults to no margin.

```json
{
  "type": "dialog",
  "data": {},
  "imageResource": "parchment",
  "imageMargins": { "top": "20%", "right": "12%", "bottom": "10%", "left": "12%" },
  "contents": [{ "text": "Welcome, traveller" }]
}
```

A **`scroll`** is a dialog on the app's own old-paper image, with margins set to suit it, a drop shadow, and text that fades at the top and bottom as it scrolls.

## Resources

`resources` names the files a game uses. Each one is `{ type, target }`. `GameDataProvider` resolves each to an absolute URL when the game loads, and the landing page resolves a game's `tileGraphic` the same way (`resolveResources` in `src/util/ResourceUtils.ts`):

| `type`     | `target` is resolved against                                                                                                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `local`    | This site's base URL (`import.meta.env.BASE_URL`)                                                                                                                                                     |
| `relative` | The directory of the JSON file the game is in: its own file, or the repository for a game written inline. Games in a raw repository can't use it ([details](game-repository-data.md#relative-paths)). |
| `url`      | Nothing: it must already be an absolute URL                                                                                                                                                           |

If a resource can't be resolved, the game's loading state becomes `resource-error`. Media fields such as `media.resource` and `stillImageResource` refer to resources by name. Templates see all of them as `resources`, for example `{{resources.star}}`.

A scene can list resources to download before it shows (`requiredResources`) or in the background (`cachedResources`), and a resource can carry a `sha256` so it is kept between visits: see [Videos](videos.md#resources-and-caching).

## Landing tile

The landing page shows each game as a square tile with its `title`, its id, its `description`, and `tileGraphic` as the background image behind them. `tileGraphic` is a resource name (see [Resources](#resources)); a game without one, or whose graphic can't be resolved, gets a plain tinted tile instead.

Magic-trifle uses its title background: `"tileGraphic": "title-background"`.

The home page's Games tab lists the games with `"promoted": true`, and its Archive tab lists the rest, each in the
repository's order. Unicornica and Party games are promoted.

## Game guides

A game with `gameGuide: true` has a **game guide** at `/game/<id>/guide`, for the operator and host to follow on any
device: the Guide button on the landing page, and in the HUD menu, shows its QR code. It lists each stage and its
challenges from their `label`s, with the `gameGuideData` each gives (`src/entities/data/GameGuideData.ts`):

- `description?`: a short summary, as plain text;
- `image?`: a resource name, eg. a picture of the scene;
- `characters?`: for a stage, the characters met in it, eg. `["Crumbles", "Reindeer-icorns"]`, for the overview;
- `steps?`: `[{ type, title, description?, images?, overview? }]`, where `type` is `npc-speech`, `player-activity`,
  `operator-activity` or `host-activity`, which sets the step's colour. The guide starts each title with its role
  (_Activity:_, _Operator:_ or _Host:_), so write `Bring them in`, not `Operator: Bring them in`; a speech's title has
  no prefix, so name the speaker, eg. `Puppycorn 1: puppy-1`.

Above the stages, the guide shows an **overview**: a block per stage, with its label and `characters`, its puzzles
and searches, and its challenges' keywords. A step joins its stage's block when it has an `overview`, eg.
`{ "name": "Mazes", "rooms": ["kitchen", "fridge"] }`.

In descriptions, lines that start with a dash and a space show as bullets, and a blank line starts a new paragraph.
After a challenge's own steps, the guide adds its `notes`, as an operator step, and a completion step: its keywords
from `solution.answers`, or _complete challenge_ if it has none. Where the game is served by `vite dev`, `vite preview`
or `start-static.sh`, the guide follows the game as it's played: see
[the progress relay](deployment.md#the-game-guides-progress-relay).

`setupGuide` is the **setup guide**, at `/game/<id>/setup`: `[{ location, container?, title, description?, images? }]`.
Steps are grouped by location: each location shows once, in the order it first appears, with its steps in list order.
So list the steps in the order the setup must be done, so that a box is locked with the right thing inside before its
key is hidden. A `container` (eg. `Key box`) shows in bold before the title (eg. `contains the tree box key`). Each
step's title checks it off, and a location is ticked once all its steps are. The checks are saved in the browser, and
the header's Clear button resets them.

Both guides show their pictures as thumbnails, cropped to one size; a click opens a picture fitted to the screen, to zoom in on. Both print with every section expanded. Every image is a resource name. `./validate-game.sh` reports any that isn't defined. Pictures only the guides use need
no `requiredResources`, so the game doesn't download them.

## Sounds

`sounds` names resources (see Resources) for the game's audio. Anything left unset is silent.

| Field                         | Plays                                     |
| ----------------------------- | ----------------------------------------- |
| `openingMusicResource`        | Music, when the stages overview shows     |
| `closingMusicResource`        | Music, on the game-complete overview      |
| `stageOpenedSoundResource`    | A sound effect, when a stage opens        |
| `stageCompletedSoundResource` | A sound effect, when a stage is completed |

For example, magic-trifle sets `"openingMusicResource": "music-opening"`, where `music-opening` is a `local` resource for `games/magic-trifle/music-1.mp3`.

Sounds can be in any format the browser plays. MP3, M4A (AAC), WAV and FLAC play in every browser the game supports;
the validator warns about others, such as Ogg, Opus and WebM audio. A sound the browser can't play is a console
warning saying so as it fails.

## Reward

`reward` is the celebration shown when a stage is completed: `animation` is the name of a [partycles](https://www.npmjs.com/package/partycles) animation, and `particleCount` (default 200) sets how many particles it launches. Without `reward` there is no celebration. Magic-trifle uses `{ "animation": "fireworks", "particleCount": 200 }`.

## Credits

`credits` lists the third-party media the game uses. The landing page shows each game's credits under that game's heading in the Attributions section: each `text` is a link when `url` is set, and plain text otherwise. The app's own media is credited under the `Footsteps` heading there, in `src/components/landing/Attributions.tsx`. Magic-trifle credits its music, sound effect and bubble text this way.

## Stylesheets

`stylesheets` lists resource names whose files are CSS the game needs, such as a web font. They load when the game is shown, and the game appears once they have loaded (or failed to). Only `https:` or same-site URLs are used; any other is skipped with a console warning. For example, magic-trifle loads its font with `"stylesheets": ["font-dynapuff"]` and sets `"fontFamily"` in `gameContainerStyle`.

## Templating

For 2.5D scenes, see [Writing a 2.5D template scene](templating.2.5D.md).

Templates are [Handlebars](https://handlebarsjs.com/guide/), rendered to HTML. In templates, `{{value}}` is HTML-escaped as usual, so use `{{{value}}}` to insert markup.

Handlebars differs from Mustache in two ways that matter here:

- Inside a block such as `{{#gameState.stages}}`, names resolve against the current item only. To reach the top-level template data, prefix the name with `@root.`, for example `{{@root.resources.star}}`.
- Only Handlebars' built-in helpers (`if`, `unless`, `each`, `with`, `lookup`, `log`) and `chars` can be used. A template that calls any other helper fails to compile, is logged, and renders nothing.
- `chars` splits text into its characters, to style each letter on its own: `{{#each (chars line)}}<span style="--i: {{@index}}">{{this}}</span>{{/each}}`. Spaces become no-break spaces, so a span holding one keeps its width.

Game repositories may be remote, so the rendered HTML is sanitised with [DOMPurify](https://github.com/cure53/DOMPurify): scripts, event-handler attributes such as `onclick`, `javascript:` URLs and `<form>` elements are removed.

A `GameSceneTemplateSourceData` gives the template's `sourceType` and its `templateSource` or `content`:

| `sourceType` | Template comes from                                             |
| ------------ | --------------------------------------------------------------- |
| `embedded`   | `content`, inline                                               |
| `local`      | `templateSource`, a path on this site. Local repositories only. |
| `relative`   | `templateSource`, resolved like a `relative` resource           |
| `url`        | `templateSource`, as an absolute URL                            |

`resolveTemplateURL` in `src/providers/GameContentCacheHook.tsx` resolves fetched templates, which are cached for the life of the game.

The committed games name their template files `.html`. Any name works, but tools that look for where a CSS class is used (such as aislop's unused-CSS check) read `.html` files and not `.hbs` ones.

### Template data

Every template is rendered with `GameTemplateData` (`src/components/core/logic/RenderDataUtils.ts`):

| Field            | What it holds                                                                                                                                             |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `gameState`      | The whole `GameState` (`gameData`, `stages`, and `current.stageId` / `current.overviewScene`), decorated by `decorateGameState` for templates. See below. |
| `componentData`  | This scene's `component.data`, as authored                                                                                                                |
| `data`           | The same `component.data`, by the name rules' expressions use                                                                                             |
| `state`          | This scene's [state](#state)                                                                                                                              |
| `game`           | The game's progress, as rules' [expressions](#expressions) see it, including `game.weather.<type>` ([weather](weather.md#reading-the-weather))            |
| `resources`      | Resource name → resolved URL                                                                                                                              |
| `scale`          | Person-scale sizes in floor units on the player's floor: see [person scale](positions-sizes-units.md#person-scale)                                        |
| `challenge`      | The challenge's `GameChallengeData`. Challenge scenes only, otherwise undefined.                                                                          |
| `challengeState` | Its `GameChallengeState` (`succeeded`, …). Challenge scenes only.                                                                                         |

`decorateGameState` (`src/components/core/logic/TemplateUtils.ts`) adds `gameState.totalStages`, and to each entry of `gameState.stages`, alongside `stage`, `availability` and `completion`:

- `index` and `oneIndex`: the stage's position, counting from 0 or 1
- `showCompleted`: the stage is complete
- `showUnlocked`: the stage is unlocked and not complete
- `showLocked`: the stage is locked

### Example

The magic-trifle stages overview draws the river in its background template (`public/games/magic-trifle/overview/background.html`), and a stepping stone per stage in its interaction template (`public/games/magic-trifle/overview/foreground.html`). A rule enters each stage when its stone is clicked. Simplified:

```json
{
  "purpose": "game-overview-stages",
  "component": {
    "type": "template",
    "interactionTemplate": {
      "sourceType": "relative",
      "templateSource": "magic-trifle/overview/foreground.html"
    },
    "backgroundTemplate": {
      "sourceType": "relative",
      "templateSource": "magic-trifle/overview/background.html"
    },
    "data": {},
    "rules": [{ "on": { "interact": "click", "target": "#stages-link-stage-1" }, "do": [{ "enterStage": "stage-1" }] }]
  }
}
```

```handlebars
{{#gameState.stages}}
  {{#showUnlocked}}
    <img
      id="stages-link-{{stage.id}}"
      src="{{@root.resources.stepping-stone}}"
      role="button"
      tabindex="0"
      alt="Stage {{oneIndex}}: play"
      style="width: calc( 75vw / {{@root.gameState.totalStages}} )"
    />
  {{/showUnlocked}}
{{/gameState.stages}}
```
