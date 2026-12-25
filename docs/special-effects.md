# Special effects

How a game makes things shake, fall, move, pulse and celebrate. Effects are [rule actions](game-data.md#rules), so they fire on the same triggers as everything else. The rules demo's Effects stage (`public/games/rules-demo/effects.html`) has a worked example of each.

[Weather](weather.md) (rain, snow, fog of war and the like) is covered on its own page.

What happens to players is covered by the player effects below, and how players are followed by [player tracking](player-tracking.md).

## Coordinate system

The game uses one system for positions and distances. In a 2.5D scene, "the whole scene" is the
[scene box](positions-sizes-units.md), not the whole screen.

| Measure                                 | Unit                                        | CSS equivalent |
| --------------------------------------- | ------------------------------------------- | -------------- |
| Horizontal position or distance         | % of the whole scene's width, from the left | `cqw`          |
| Vertical position or distance           | % of the whole scene's height, from the top | `cqh`          |
| A distance with no direction, or a size | % of the whole scene's width                | `cqw`          |

**A position places the centre of the element.** CSS `left` and `top` place its corner, so `"end": { "left": 50, "top": 20 }` and `left: 50cqw; top: 20cqh` put an element in different places.

Positions mean the same at any scale, in any column of a stage's challenges, and whether or not the camera is mirrored, as mirroring only flips the players' canvases.

Use `cqw` and `cqh` to position items in template CSS too. `%` only matches in a template that fills the scene, and with challenges side by side the parent is one column. Give highlight styles such as `shadow` in `cqw`, so they scale with the scene. Other author-supplied lengths work in any CSS unit, but the same applies: `gameContainerStyle`, and `initialState` or `set` values used as positions in a template.

These measure something else, so they differ:

| Where                                        | Measures                                                                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `threshold`                                  | The fraction of a body part inside an element.                                                                            |
| Dialog and scroll text margins               | A % of the dialog's image, as they position text on that image.                                                           |
| `jumpMinRise`, `jumpStill`, `jumpMinDescent` | A fraction of the player's height or rise, so a jump counts the same near or far from the camera. These are app settings. |
| `cameraDepthDeadband`, `cameraFeatherPx`     | A % of the scene's height, and pixels on the canvas. These are app settings too.                                          |

Two limits:

- **Inside a dialog or scroll**, `cqw` and `cqh` measure the dialog's own cell, as it is a size container. That is one column when challenges are side by side. Effects allow for this, but CSS in a dialog's template can't.
- **Each column has `overflow: hidden`**, so an item can't visibly move out of its own column, wherever a position puts it.

## Common properties

| Property     | Type                   | Meaning                                                                                |
| ------------ | ---------------------- | -------------------------------------------------------------------------------------- |
| `effect`     | string                 | Which effect to run.                                                                   |
| `target`     | CSS selector           | The elements to apply it to, or `"event"`. See [Targets](#targets).                    |
| `durationMs` | `time \| "indefinite"` | How long it runs. See [Duration](#duration).                                           |
| `cycleMs`    | time                   | The length of one loop, when `durationMs` is `"indefinite"`.                           |
| `easing`     | CSS easing function    | How it speeds up and slows down.                                                       |
| `delayMs`    | time                   | How long to wait before starting, on any action. Defaults to `0`. See [Delay](#delay). |

A **time** is a number of milliseconds, or an [expression](game-data.md#expressions) worked out from the scene's
state: `delayMs` when its action's turn comes, and `durationMs` and `cycleMs` as the effect starts. This sends an
obstacle across in a random time, faster as the score rises:

```json
{
  "effect": "item-move",
  "target": "#snowball",
  "start": { "left": 110, "top": 80 },
  "end": { "left": -10, "top": 80 },
  "durationMs": "max(1500, 4000 - state.score * 50)",
  "delayMs": "random(500, 2500)"
}
```

An expression that doesn't work out to a number of at least 0 is logged, naming the rule, and that action is
skipped; the rule's other actions still apply, and a [series](game-data.md#series-and-parallel-groups) carries on.

These apply to every effect:

- **Bad values** are an error when the game loads, naming the rule: a negative number for a time, an expression that doesn't parse, an `easing` or `target` the browser can't parse, an effect that doesn't exist, or one of the mistakes listed under each effect.
- **Firing again:** an effect fired on an element or player already running the same effect restarts it. Different effects run together. A player already leaving ignores another `player-fall` or `player-spin-away`.
- **Reduced motion:** for players who prefer reduced motion, nothing moves. `quake` doesn't play. `item-fall`, `item-move`, `player-fall` and `player-spin-away` jump straight to their end. `item-slide` is the exception: it still runs, as it is how an item moves, and the game can't be played without it. `player-static` and `item-static` show, but don't flicker. Game state changes as it would otherwise, and `effectEnd` still fires and each effect still ends, so a series runs in order and these players can still finish the game.
- **Ending, for what waits on it:** a named effect, or one in a [series or parallel group](game-data.md#series-and-parallel-groups), ends as it first finishes, or is stopped or started again, on one of its elements; on players, once every chosen player's has finished or been cut short, as they can finish at different times. It ends at once if it found nothing to play on, or chose no players (as in `mouse-feet`). `stop` ends at once; a `player-static` it stops ends once it has faded out, so a series waiting on an endless static carries on. The elements of one effect start together and last as long.
- **Not saved:** effects and player states last for the session, like rewards. Reloading shows items where their templates put them.

### Ending with the scene

Every effect and animation ends when its scene closes or resets, except sounds and rewards: those playing or waiting on a `delayMs` carry on, as rules usually play them in the same step that closes the scene. Items return to where the template puts them, and delays still waiting are cancelled.

A scene resets when `resetState` or `resetChallenge` runs, a reset scene shows, or a scene with `resetStateOnShow` shows again. It then starts afresh: its template is rebuilt, so its CSS animations restart; its `every` and `after` timers restart; its `start` rules fire again; and its `when` rules begin again. A player (or the mouse) already over one of its elements enters it again. A `start` rule can't itself reset the scene, which is an error when the game loads, as it would never stop. A scene that resets itself more than 10 times in a second by some other route is logged and stopped.

A fallen item stays off-screen during the scene's fade as its scene closes, rather than snapping back into view: it goes when the scene does.

## Duration

| Effect                                                 | `"indefinite"` | One loop is                                  |
| ------------------------------------------------------ | -------------- | -------------------------------------------- |
| `quake`                                                | Allowed        | `cycleMs`                                    |
| `item-fall`                                            | Allowed        | `cycleMs`, then it starts again from the top |
| `item-move`                                            | Allowed        | `cycleMs`, then it starts again from `start` |
| `item-slide`                                           | Error on load  | It must have an end, to reach its place      |
| `item-spin-away`                                       | Allowed        | `cycleMs`, then it starts again from rest    |
| `highlight`                                            | Allowed        | The length of its `sequence`                 |
| `item-static`, `player-static`                         | Allowed        | Doesn't loop: it holds                       |
| `player-fall`, `player-spin-away`                      | Error on load  | They must finish, to remove the player       |
| `player-freeze`, `player-unfreeze`                     | Doesn't apply  | They have no duration, and apply at once     |
| `player-invisible`, `player-visible`, `player-restore` | Error on load  | They are one-way changes                     |

An indefinite effect ends with `stop`, or when its scene closes or resets.

## Delay

Every action takes an optional `delayMs`.

```json
{
  "on": { "interact": ["jump-onto"], "target": "#bridge" },
  "do": [
    { "effect": "quake", "target": "#bridge", "dx": 0.5, "dy": 0.5, "durationMs": 400 },
    { "effect": "item-fall", "target": "#bridge", "delayMs": 400 },
    { "set": { "bridgeGone": "true" }, "delayMs": 1400 }
  ]
}
```

- A rule's `if` is checked when it fires, and not again after the delay.
- In a plain `do` list, later actions don't wait for a delayed one: each counts from when the rule fired. In a
  [series](game-data.md#series-and-parallel-groups), a delay counts from when the action before it ended, so the
  bridge above can be `{ "series": [quake, item-fall, set] }`, with no times matched by hand.
- A delayed action's expressions are worked out when it runs, from the state at that time, using the `event` from when the rule fired.
- A delayed action is cancelled if its scene closes or resets first, so a late `completeChallenge` or `set` can't change a scene that has moved on. Sounds and rewards are the exception, as above.
- `delayMs` can be an expression, worked out when the rule fires, from the state and event at that time.

## Targets

A `target` looks inside the scene whose rule fired, so two challenges side by side can use the same ids. It can also use these classes, which are outside any scene:

| Class                         | Elements                                                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `.player`                     | Every player.                                                                                                                         |
| `.player-N` (eg. `.player-1`) | One player. See [player numbers](player-tracking.md#player-numbers). `N` is read as the effect starts, and it stays with that player. |
| `.scene-background`           | The background layer, `#scene-background`: every shown scene's `backgroundTemplate`.                                                  |
| `.scene-interaction`          | The interaction layer, `#scene-interaction`: every shown scene's `interactionTemplate`.                                               |
| `.scene-overlay`              | The overlay layer, `#scene-overlay`: every shown scene's `overlayTemplate`, dialogs and scrolls included.                             |

- **Items move, not layers.** An effect on `.scene-background`, `.scene-interaction` or `.scene-overlay`, or with no `target`, applies to each top-level item (`.templateBody > *`) of the shown scenes in that layer, never to the layer itself.
- **Wrappers around floor items.** A top-level item holding [floor-placed](game-data.md#floor-placed-items) items gives its children instead, recursively: moving the wrapper would make it a stacking context, so items inside it could no longer sit between players. A `target` that names one directly logs a warning, and those items can't sort among players during the effect.
- **Old layer names are errors.** A `target` naming `.scene-foreground` or an old container such as `#challenges-foreground-container` fails validation, naming the three layers to use instead.
- **Dialogs and scrolls** give their whole frame, keeping the image, text and controls together, as one motion even with `consistentMotion: false`.
- **`"event"`:** the element the rule fired for, by its `event.id`: the one clicked or entered, the copy a named
  [spawn](game-data.md#spawn-and-despawn) has just added, or the element an `effectEnd` or `animationEnd` fired for.
  See [the `event` target](game-data.md#the-event-target).
- **Missing elements:** a `target` matching nothing logs a warning. A `stop` with nothing to stop is fine. Effects wait up to 5 s for their scene's elements to reach the screen first, as a scene's state changes before its fade is over.
- **Give items an `id`.** An effect stays on its element through template re-renders, but an element without an `id` may be replaced by one.

An effect on an element can't be applied to everything a player's canvas does:

| Effect                                 | On `.player` or `.player-N` | Why                                                                                                                               |
| -------------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `reward`                               | Allowed                     | The burst uses the centre of their body.                                                                                          |
| `quake`                                | Allowed                     | The silhouette moves away from where interactions measure it, but only briefly.                                                   |
| `highlight` with `filter`              | Allowed                     | `brightness()` and `drop-shadow()` follow the silhouette. It redraws a scene-sized filter each camera frame, so use it sparingly. |
| `highlight` with `shadow` or `outline` | Error on load               | These draw around the canvas's rectangle, which is the whole scene. Use `filter: drop-shadow()`.                                  |
| `item-fall`                            | Error on load               | The silhouette would leave while the player stays active. Use `player-fall`.                                                      |
| `item-move`, `item-slide`              | Error on load               | The silhouette would move away from where the player is really interacting.                                                       |
| `item-static`                          | Error on load               | Use `player-static`.                                                                                                              |

## Item effects

These all default `target` to every item in the shown scenes, which is rarely what you want for `item-fall` and `item-move`.

### Quake

```json
{
  "on": { "interact": ["jump-from"], "target": "#some-element" },
  "do": [{ "effect": "quake", "target": "#some-element", "dx": 1, "dy": 0, "durationMs": 1000, "easing": "ease-out" }]
}
```

Any jump shakes the whole scene, with each item moving differently:

```json
{
  "on": { "interact": ["jump"] },
  "do": [{ "effect": "quake", "dx": 0.5, "dy": 1, "consistentMotion": false }]
}
```

| Property           | Type                     | Default | Meaning                                                                                                                           |
| ------------------ | ------------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `dx`               | number                   | `0`     | How far to shake horizontally, as a % of the scene's width.                                                                       |
| `dy`               | number                   | `0`     | How far to shake vertically, as a % of the scene's height.                                                                        |
| `consistentMotion` | boolean                  | `true`  | Whether all items shake with the same motion. If `false`, each item's motion is random.                                           |
| `durationMs`       | `number \| "indefinite"` | `1000`  | How long the shake lasts.                                                                                                         |
| `cycleMs`          | number                   | `100`   | The time for one shake there and back.                                                                                            |
| `easing`           | CSS easing function      | none    | How the strength fades, to nothing by the end. Without one, the full `dx` and `dy` apply throughout. Ignored when `"indefinite"`. |
| `rampInMs`         | number                   | none    | Milliseconds over which it grows from still to full strength at its start. Needs a `durationMs` that isn't `"indefinite"`.        |
| `rampOutMs`        | number                   | none    | Milliseconds over which it dies down to still at its end, as a quick fade-out. Needs a `durationMs` that isn't `"indefinite"`.    |

An item reaching every edge of the scene is enlarged just enough while it shakes that no gap shows at the edge.

### Item fall

```json
{
  "on": { "interact": ["jump-from"], "target": "#some-element" },
  "do": [{ "effect": "item-fall", "target": "#some-element", "durationMs": 1000, "easing": "ease-in" }]
}
```

| Property     | Type                     | Default  | Meaning                                                                                                  |
| ------------ | ------------------------ | -------- | -------------------------------------------------------------------------------------------------------- |
| `durationMs` | `number \| "indefinite"` | `1000`   | Time until the element has left the scene. If `"indefinite"`, it falls again from the start, repeatedly. |
| `cycleMs`    | number                   | `1000`   | The length of one fall, when `"indefinite"`.                                                             |
| `easing`     | CSS easing function      | `linear` | How the fall speeds up.                                                                                  |

The element stays off-screen until its scene resets. Off-screen, it can't be interacted with, as interactions measure where elements appear.

### Item move

```json
{ "effect": "item-move", "target": "#lift", "start": { "left": 50, "top": 100 }, "end": { "left": 50, "top": 50 } }
```

| Property     | Type                     | Default                  | Meaning                                                                           |
| ------------ | ------------------------ | ------------------------ | --------------------------------------------------------------------------------- |
| `start`      | position                 | where the element is now | Where the move begins.                                                            |
| `end`        | position                 | required                 | Where the move ends. The element stays there until its scene resets.              |
| `durationMs` | `number \| "indefinite"` | `1000`                   | How long the move takes. If `"indefinite"`, it jumps back to `start` and repeats. |
| `cycleMs`    | number                   | `1000`                   | The length of one move, when `"indefinite"`.                                      |
| `easing`     | CSS easing function      | `linear`                 | How the move speeds up and slows down.                                            |

A position is one of:

| Form                                             | Meaning                                                     |
| ------------------------------------------------ | ----------------------------------------------------------- |
| `{ "left": 50, "top": 20 }`                      | A place in the scene.                                       |
| `{ "by": { "left": 0, "top": -10 } }`            | An amount from where the element is when the effect starts. |
| `{ "from": "#selector", "left": 0, "top": -10 }` | An amount from the centre of another element.               |

### Item slide

Slides a 2.5D element through the scene, on any of its axes: across (`x`), into the scene (`y`) and up from the
floor (`z`). It rewrites the floor attributes (`data-floor-x`, `data-floor-y`, `data-floor-height`) of the element
and of every [floor-placed item](game-data.md#floor-placed-items) inside it. They move together, keeping their
distances, so a shape and its shadow stay together; an item with no value on an axis stays as it is on that axis, so
a shadow stays on the floor as its shape rises. Floor placement draws them where they now stand each frame: they grow
as they come closer and sort among players by depth. The camera checks a player's depth (`data-floor-thickness`) at
the depth the item has reached. An item whose `data-floor-x` is `beyond-viewport-left` or `beyond-viewport-right`
slides in from just past that edge of the screen.

```json
{ "effect": "item-slide", "target": "event", "to": { "y": 130 }, "durationMs": "max(2000, 5000 - state.score * 50)" }
```

```json
{ "effect": "item-slide", "target": "#bird", "to": { "x": "right-wall", "z": "scale.chest" }, "easing": "ease-in-out" }
```

`atLeast` and `atMost` keep where it ends within limits, so an item can drop to a height and still end wholly on
screen, whatever the room or screen. A limit is a number, a floor keyword, or a screen edge: `at-left-edge` and
`at-right-edge` on `x`, where its side meets that edge of the screen at its depth; `at-top-edge` and `at-bottom-edge` on
`z`, the height that puts its top on the screen's top, or its bottom on the screen's bottom. A screen edge is worked
out from where the item was last drawn, so it is ignored until it has been. An axis named in a limit but not in `to`
stays where it is unless that is past the limit, when it slides back inside.

```json
{
  "effect": "item-slide",
  "target": "#spider",
  "to": { "z": 18 },
  "atLeast": { "x": "at-left-edge" },
  "atMost": { "x": "at-right-edge", "z": "at-top-edge" }
}
```

| Property     | Type                          | Default  | Meaning                                                                                                                                                                                                   |
| ------------ | ----------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `to`         | `{ x?, y?, z? }` floor values | required | Where it ends, on at least one axis: see [floor values](#floor-values). Below 0 on `y` is behind the floor, towards the horizon; past 100 is in front of it.                                              |
| `atLeast`    | `{ x?, y?, z? }` limits       | none     | The least it ends at on each axis named: a number, a [floor keyword](#floor-values), or a screen edge (above).                                                                                            |
| `atMost`     | `{ x?, y?, z? }` limits       | none     | The most it ends at on each axis named, as `atLeast`.                                                                                                                                                     |
| `durationMs` | time                          | `1000`   | How long the slide takes. It can't be `"indefinite"`.                                                                                                                                                     |
| `easing`     | CSS easing                    | `linear` | How it speeds up and slows down: `ease-in`, `cubic-bezier()`, `steps()`, or any curve as points with `linear()`, eg. `linear(0, 0.1 50%, 1)`. A JavaScript function can't be given, as game data is JSON. |

It ends, firing `effectEnd` (and `actionEnd` if named), when it reaches `to`, and the element stays there; in a
[series](game-data.md#series-and-parallel-groups) the next action waits for it. It stops quietly, firing nothing,
when `stop` ends it or the element leaves the page (eg. a `despawn`). It runs even for players who prefer reduced
motion. An axis with no floor attribute on the element or in it logs a warning and doesn't move; if no axis can move,
it ends at once. Sliding a wrapper doesn't trap its floor items, so it logs no warning about sorting among players.
To remove an item once it has gone far enough, follow it with an [out of bounds trigger](#out-of-bounds-trigger).
While it slides, and for a frame after, the item doesn't [remain visible](templating.2.5D.md#floor-items-that-remain-visible): it neither steps aside nor counts as obscuring others. If it had stepped aside, where it ends is its new home.

#### Floor values

A floor value is one coordinate, in floor units: `x` is 0–100 across the floor from its left, `y` is 0 at its back
and 100 at its front, and `z` is the height, as `data-floor-height` is.

| Form       | Example                                             | Meaning                                                                                                   |
| ---------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| number     | `115`                                               | That coordinate.                                                                                          |
| keyword    | `"horizon"`                                         | A place in the scene: see below.                                                                          |
| expression | `"scale.chest + 5"`                                 | A [filtrex](filtrex.md) expression, worked out as the rule fires. It can read `scale`, eg. `scale.chest`. |
| offset     | `{ "by": -10 }`, `{ "from": "rear-wall", "by": 5 }` | An amount (a number or an expression) from where the item is, or from a keyword.                          |

The keywords for `x` are `left` (0), `right` (100), `left-wall` and `right-wall`; for `y`, `back` (0), `front` (100),
`rear-wall` and `horizon`. Walls and the horizon are where the scene's [surfaces](templating.2.5D.md) stand. `z` has
no keywords: use a number or an expression over `scale`. A keyword on the wrong axis is an error on load; a keyword
naming a wall the scene lacks logs an error, and that axis doesn't move.

### Item spin away

Knocks an element off the scene, turning as it goes, like [`player-spin-away`](#spin-away) for players. It stays
off-screen until its scene resets. A floor item turns and grows about the point it stands on (or its middle, with `pivot`), and an effect on one
that has just appeared waits for it to be placed on the floor.

```json
{ "effect": "item-spin-away", "target": ".ring-gone", "durationMs": 1500, "opacity": 0, "zoom": 1.2, "rotations": 1 }
```

| Property     | Type                               | Default                     | Meaning                                                                                   |
| ------------ | ---------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------- |
| `durationMs` | `number \| "indefinite"`           | `1000`                      | Time until the element is off-screen. If `"indefinite"`, it spins away again, repeatedly. |
| `cycleMs`    | number                             | `1000`                      | The length of one spin, when `"indefinite"`.                                              |
| `angle`      | `{ "min": number, "max": number }` | `{ "min": -60, "max": 60 }` | The directions it may leave in, as for `player-spin-away`. One is picked at random.       |
| `zoom`       | number                             | `1`                         | How much bigger or smaller it is by the time it is off-screen, as a multiple above 0.     |
| `opacity`    | number, 0–1                        | `1`                         | How opaque it is by the time it is off-screen.                                            |
| `rotations`  | number                             | `2`                         | How many times it turns on the way. The direction of spin is random.                      |
| `easing`     | CSS easing function                | `ease-out`                  | How the movement slows.                                                                   |
| `pivot`      | `"anchor"`, `"centre"`             | `"anchor"`                  | The point it turns and grows about.                                                       |

It turns about the element's transform origin: its centre, or its anchor if it is a floor item. With
`"pivot": "centre"`, a floor item turns about its drawn middle instead, so it seems to tumble on the spot as it goes,
rather than swing round its feet; an `"easing": "ease-in"` then makes it set off slowly. It fades with a
`filter`, which adds to any filter it has. A player can't be its target: use `player-spin-away`.

### Item static

Covers an element in blocks of static, like [`player-static`](#static) for players, so it seems partly there. It takes
the same keys, with `target` in place of `players`.

```json
{ "effect": "item-static", "target": "#ghost", "proportion": 1, "easeMs": 0, "durationMs": 3000, "easeOutMs": 3000 }
```

That one starts the ghost wholly in static, so unseen, and brings it fully into view over 3 s. To keep an element
unseen until then, start it with `"proportion": 1`, `"easeMs": 0` and `"durationMs": "indefinite"`. Starting it again
replaces it.

It masks the element (`mask-image`), with blocks sized against the scene's width as on players, and changes its pattern
about 15 times a second. Its end, `stop`, or its scene closing takes the mask away at once: unlike `player-static`, a
stopped one doesn't fade out. A player can't be its target: use `player-static`.

### Highlight

This pair of rules pulses an element while a player is near it:

```json
[
  {
    "on": { "interact": ["near-enter"], "target": "#some-element", "within": 10 },
    "do": [
      {
        "effect": "highlight",
        "target": "#some-element",
        "durationMs": "indefinite",
        "sequence": [
          { "filter": "brightness(1.5)", "shadow": "0 0 2cqw gold", "durationMs": 500, "easing": "ease-in" },
          { "filter": "brightness(1)", "shadow": "0 0 0 gold", "durationMs": 500, "easing": "ease-out" }
        ]
      }
    ]
  },
  {
    "on": { "interact": ["near-exit"], "target": "#some-element", "within": 10 },
    "do": [{ "effect": "stop", "target": "#some-element", "stop": "highlight" }]
  }
]
```

| Property     | Type                     | Default                 | Meaning                                                                               |
| ------------ | ------------------------ | ----------------------- | ------------------------------------------------------------------------------------- |
| `durationMs` | `number \| "indefinite"` | once through `sequence` | `"indefinite"` repeats the sequence until stopped. A number repeats it for that long. |
| `sequence`   | list of steps            | required                | A series of styles, played in order.                                                  |

Each step of `sequence`:

| Property     | Type                | Default | Meaning                                                                           |
| ------------ | ------------------- | ------- | --------------------------------------------------------------------------------- |
| `filter`     | CSS `filter`        | none    | Applied to the element.                                                           |
| `shadow`     | CSS `box-shadow`    | none    | Applied to the element.                                                           |
| `outline`    | CSS `outline`       | none    | Applied to the element.                                                           |
| `durationMs` | number              | `1000`  | How long the step takes.                                                          |
| `easing`     | CSS easing function | none    | How the step's styles build. Without one, they apply at full strength throughout. |

When the sequence ends, the element returns to its own styles. There is no `border`, as that can change an element's size, which moves its layout and where the camera thinks it is: use `outline`.

## Stopping an effect

```json
{ "effect": "stop", "target": "#some-element", "stop": "highlight" }
```

| Property  | Type                    | Default     | Meaning                                              |
| --------- | ----------------------- | ----------- | ---------------------------------------------------- |
| `target`  | CSS selector            | every item  | The elements to stop effects on.                     |
| `players` | `"triggering"`, `"all"` | none        | The players to stop effects on, instead of `target`. |
| `stop`    | an effect's name        | all effects | Which effect to stop.                                |

An item returns to where its template puts it, even from a finished `item-fall` or `item-move`. `player-static` fades away over its `easeMs`.

`player-fall` and `player-spin-away` must finish, so `stop` can't end them. The one-way effects (`player-invisible`, `player-visible`, `player-freeze`, `player-unfreeze`, `player-restore`) have nothing running to stop, and have their own opposites. Naming any of these is an error on load.

## Effect end trigger

Fires when an effect finishes, so a game can follow one thing with another without matching times by hand. For one
effect after another in a single rule, a [series](game-data.md#series-and-parallel-groups) is simpler; this trigger
suits following any effect of a kind, eg. removing each spawned obstacle as its move ends.

```json
[
  {
    "on": { "interact": ["jump-onto"], "target": "#bridge" },
    "do": [{ "effect": "item-fall", "target": "#bridge" }]
  },
  {
    "on": { "effectEnd": "item-fall", "target": "#bridge" },
    "do": [{ "set": { "bridgeGone": "true" } }]
  }
]
```

| Property    | Type             | Default     | Meaning                                          |
| ----------- | ---------------- | ----------- | ------------------------------------------------ |
| `effectEnd` | an effect's name | required    | The effect to watch for.                         |
| `target`    | CSS selector     | any element | Only fire for these elements. Item effects only. |

- **How often:** once per element or player, as `animationEnd` does. `event.id` is the element's id, and `event.player` the player's number.
- **Where:** it fires rules in the scene whose rule started the effect.
- **When it doesn't fire:** if the effect was ended early by `stop`, or by its scene closing or resetting, or if its element has been [despawned](game-data.md#spawn-and-despawn). An `"indefinite"` effect has no end.
- **Reduced motion:** it still fires, as the effect has jumped to its end.
- **Player effects:** `game.players.removed` has already changed by the time `player-fall` and `player-spin-away` fire this. `player-freeze` and `player-unfreeze` fire it at once.

## Out of bounds trigger

Fires when a 2.5D item goes outside an area, eg. as a slide takes it past the front of the floor, so it can be
removed.

```json
{ "on": { "outOfBounds": { "front": 115 }, "target": ".slide" }, "do": [{ "despawn": "event" }] }
```

| Property      | Type                                              | Default  | Meaning                                                                                                                                                                                                            |
| ------------- | ------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `outOfBounds` | `{ left?, right?, rear?, front?, top?, bottom? }` | required | The area, by at least one side. Each side is a [floor value](#floor-values) on its axis (`left`, `right`: x; `rear`, `front`: y; `top`, `bottom`: height); an offset needs a `from`. A side left out is unbounded. |
| `target`      | CSS selector                                      | required | The elements to watch.                                                                                                                                                                                             |

- **How often:** once per element, the first frame it is outside, with `event.id` as its id. A side's expression is worked out each frame, so it can follow the scene's state.
- **What it measures:** each axis on the element, or, for a wrapper with no floor attributes of its own, on its first floor item with a value on that axis. An element with no value on an axis is never outside on it.
- **Where:** only elements in shown scenes, while the rule's scene shows.

## Player effects

These use `players` rather than `target`, as a rule usually means "whoever did this": see [choosing players](player-tracking.md#choosing-players). They need the camera, and `visionSmoothing` on. With a camera refused or failed in play, they do nothing and the game plays on. On a scene whose [avatar mode](game-data.md#scene-and-avatar-modes) can never be `camera`, they are an error on load:

```text
stages[0] (pits) › challenges[0] (floor) › scenes[0] (challenge-in-progress) › rules[2].do[0]:
player-fall needs a player, but this scene's avatar mode is never "camera"
```

### Falling

```json
{
  "on": { "interact": ["foot-enter"], "target": ".pit", "threshold": 0.3 },
  "do": [{ "effect": "player-fall", "durationMs": 1000, "easing": "ease-in" }]
}
```

| Property     | Type                    | Default        | Meaning                                                     |
| ------------ | ----------------------- | -------------- | ----------------------------------------------------------- |
| `players`    | `"triggering"`, `"all"` | `"triggering"` | Who falls.                                                  |
| `durationMs` | number                  | `1000`         | Time until they are off-screen. `"indefinite"` is an error. |
| `easing`     | CSS easing function     | `linear`       | How the fall speeds up.                                     |

From the moment they start to fall, their image freezes, they can't interact with anything, and they fire the `-exit` of whatever they were over. Their depth stays as it was. Once off-screen they are removed.

They drop into the floor where they stood, shrinking a little (to 80%) about their feet as they go. Mark the floor
areas that hold a player up with `data-floor-load-bearing`; the topmost area under a point (the last in the
template) decides:

- **On a load-bearing area** (eg. lava they sink into), they are hidden below their own floor line.
- **Elsewhere** (eg. a pit), they are hidden below the first load-bearing floor in front of them, so they fall behind
  it.
- **With nothing load-bearing in front**, nothing hides them, and they drop off the bottom of the screen.

The line is straight, across the whole floor, so the floor either side of a pit narrower than the player doesn't hide
them.

### Spin away

```json
{
  "on": { "interact": ["body-enter"], "target": ".boulder", "threshold": 0.2 },
  "do": [
    {
      "effect": "player-spin-away",
      "durationMs": 1200,
      "angle": { "min": -60, "max": 60 },
      "zoom": 0.3,
      "opacity": 0,
      "rotations": 2
    }
  ]
}
```

| Property     | Type                               | Default                     | Meaning                                                                                                                                |
| ------------ | ---------------------------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `players`    | `"triggering"`, `"all"`            | `"triggering"`              | Who spins away.                                                                                                                        |
| `durationMs` | number                             | `1000`                      | Time until they are off-screen. `"indefinite"` is an error.                                                                            |
| `angle`      | `{ "min": number, "max": number }` | `{ "min": -60, "max": 60 }` | The directions they may leave in, in degrees on screen. `0` is straight up, `90` is right, and `-90` is left. One is picked at random. |
| `zoom`       | number                             | `1`                         | How much bigger or smaller they are by the time they are off-screen, as a multiple above 0.                                            |
| `opacity`    | number, 0–1                        | `1`                         | How opaque they are by the time they are off-screen.                                                                                   |
| `rotations`  | number                             | `2`                         | How many times they turn on the way. The direction of spin is random.                                                                  |
| `easing`     | CSS easing function                | `ease-out`                  | How the movement slows.                                                                                                                |

Depth, interactions, `-exit`s, freezing and removal work as for falling. They turn about the centre of their body, not of their canvas, and the distance allows for `zoom`, so a large player has fully left before they are removed.

### Invisible and visible

```json
{ "effect": "player-invisible", "players": "triggering", "durationMs": 500 }
```

| Property     | Type                    | Default        | Meaning                                              |
| ------------ | ----------------------- | -------------- | ---------------------------------------------------- |
| `players`    | `"triggering"`, `"all"` | `"triggering"` | Who changes.                                         |
| `durationMs` | number                  | `0`            | How long the fade takes. `"indefinite"` is an error. |
| `easing`     | CSS easing function     | `linear`       | How the fade progresses.                             |

An invisible player is still active, and can still interact.

### Freeze and unfreeze

This freezes whoever touches the ice for 3 seconds:

```json
{
  "on": { "interact": ["body-enter"], "target": ".ice", "threshold": 0.2 },
  "do": [{ "effect": "player-freeze" }, { "effect": "player-unfreeze", "delayMs": 3000 }]
}
```

A frozen player can't fire rules, so `player-unfreeze` needs `"players": "all"`, or a delay from the rule that froze them, as above.

Both apply at once. The player's silhouette and picture stop updating, and they fire the `-exit` of whatever they were over. They are still active, and count in `game.players.frozen`. Once unfrozen, they return to the live camera, so may appear to jump, and enter anything they are already over. A frozen player can still fall or spin away, but `player-unfreeze` does nothing to one leaving or removed.

### Static

Makes the player seem partly transparent, like a detuned TV.

```json
{ "effect": "player-static", "durationMs": "indefinite", "pixelSize": 0.5, "proportion": 0.6, "easeMs": 500 }
```

| Property     | Type                     | Default        | Meaning                                                                                                    |
| ------------ | ------------------------ | -------------- | ---------------------------------------------------------------------------------------------------------- |
| `players`    | `"triggering"`, `"all"`  | `"triggering"` | Who it applies to.                                                                                         |
| `durationMs` | `number \| "indefinite"` | `"indefinite"` | How long it lasts, including easing in and out. If `"indefinite"`, it holds until stopped, then eases out. |
| `pixelSize`  | number                   | `0.5`          | The size of each block of static, as a % of the scene's width.                                             |
| `proportion` | number, 0–1              | `0.5`          | The target proportion of the player's pixels made transparent.                                             |
| `easeMs`     | number                   | `500`          | How long it takes to reach `proportion`, and to fade away again.                                           |
| `easeOutMs`  | number                   | `easeMs`       | How long it takes to fade away, if different.                                                              |
| `easing`     | CSS easing function      | `linear`       | How the proportion changes while easing.                                                                   |

The player is still active and can still interact, as this only changes how they are drawn. It goes over a frozen image too.

To bring players in out of static, as if they had just arrived, start it in full and fade it away:
`{ "effect": "player-static", "players": "all", "proportion": 1, "easeMs": 0, "durationMs": 2700, "easeOutMs": 2500 }`.

### Restore

```json
{ "effect": "player-restore", "players": "all", "durationMs": 500 }
```

| Property     | Type                    | Default        | Meaning                                                                                                   |
| ------------ | ----------------------- | -------------- | --------------------------------------------------------------------------------------------------------- |
| `players`    | `"triggering"`, `"all"` | `"triggering"` | Who to restore. Removed players can't fire rules, so this is usually `"all"`, which includes the removed. |
| `durationMs` | number                  | `500`          | How long they take to fade back in. `"indefinite"` is an error.                                           |

See [how players are restored](player-tracking.md#restoring) for when this happens by itself.

## Rewards

A `reward` action shows a [partycles](https://www.npmjs.com/package/partycles) celebration. It isn't shown to players who prefer reduced motion. A burst from a floor item that has just appeared waits for it to be placed on the floor.

```json
{ "reward": { "animation": "stars", "particleCount": 40 }, "target": "#prize" }
```

| Property  | Type                            | Default           | Meaning                                                                                                                |
| --------- | ------------------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `reward`  | `{ animation, particleCount? }` | required          | The celebration, as for a game's [`reward`](game-data.md#reward).                                                      |
| `target`  | CSS selector, or `"event"`      | the game's middle | Each burst starts from the centre of a matching element; with `"event"`, the element the rule fired for.               |
| `players` | `"triggering"`, `"all"`         | none              | Each burst starts from the centre of a player's body, instead of `target`; from the mouse's feet when the mouse plays. |
| `delayMs` | number                          | `0`               | How long to wait first.                                                                                                |

A burst on `.player-N` starts from the centre of the player's body too, as the centre of their canvas would be the middle of the scene. If the element has gone by the time a delayed reward plays, it starts from the middle of the game.

A game's `reward` is separate, and plays as a stage completes.

## Template CSS animations

A template can animate its own elements with CSS, in the game's [stylesheets](game-data.md#stylesheets). These restart when their scene resets, and end when it closes. Use the [`animationEnd` and `transitionEnd` triggers](game-data.md#rules) to follow them, as those don't fire for effects, which use the Web Animations API.
