# Writing a 2.5D template scene

A reference for writing a scene's HTML for the floor: how the scene is declared in game data, where its styles and
rules go, and every class and attribute the engine reads. It links to longer explanations rather than repeating them:
[Positions, sizes and units](positions-sizes-units.md) covers how things are measured, the
[2.5D tutorial](tutorials/2-5d-scene.md) builds a scene step by step,
[Using players' floor positions](tutorials/floor-positions.md) uses where players stand, and
[Converting a scene to 2.5D](tutorials/converting-to-2-5d.md) moves an existing one.
[`public/games/rules-demo/videos/spaceship.html`](https://github.com/instantiator/footsteps/blob/main/public/games/rules-demo/videos/spaceship.html)
is a whole room made this way.

Paste each template into its tab (**Background**, **Interaction** or **Overlay**) in the scene renderer
(`/scene-renderer`) to see it, and each tab's validator warnings, as you write.

## 1. A template scene in game data

A scene is a template scene when its `component.type` is `"template"`. Set `"scene": "2.5D"` on it, its stage or the
game's `modules` to lay it out on the floor ([scene and avatar modes](game-data.md#scene-and-avatar-modes)).

```json
{
  "purpose": "challenge-in-progress",
  "scene": "2.5D",
  "component": {
    "type": "template",
    "data": { "title": "The bridge" },
    "backgroundTemplate": { "sourceType": "relative", "templateSource": "bridge/background.html" },
    "interactionTemplate": {
      "sourceType": "embedded",
      "content": "<div data-floor-x=\"50\" data-floor-y=\"60\">…</div>"
    },
    "overlayTemplate": { "sourceType": "relative", "templateSource": "bridge/score.html" },
    "rules": []
  }
}
```

| Key                   | What it does                                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `backgroundTemplate`  | The HTML behind everything that stands: backgrounds, floor areas, a backdrop picture. Not sorted by depth ([layers](game-data.md#layers)).                                     |
| `interactionTemplate` | The HTML that stands among the players: floor items, walls, `screen-foreground`. Floor items sort among the players, and the other scenes' floor items, by depth.              |
| `overlayTemplate`     | HTML in front of every player and all weather: scores, timers, hints. Nothing in it is placed on the floor.                                                                    |
| `sourceType`          | Where a template's text comes from: `embedded` (the `content` inline), or `local`, `relative` or `url`, read from `templateSource`. See [templating](game-data.md#templating). |
| `data`                | Values for the templates, as `{{data.title}}` (and `componentData`). Rules' expressions see it as `data`.                                                                      |
| `initialState`        | The scene's [state](game-data.md#state), as `{{state.x}}`.                                                                                                                     |
| `rules`               | What the scene does: see [3. Rules](#3-rules).                                                                                                                                 |

Templates are [Handlebars](game-data.md#templating) over the [template data](game-data.md#template-data):
`state`, `data`, `game`, `resources`, and `scale`, the person-scale sizes in floor units (`{{scale.metre}}`, `{{scale.door}}`;
the full list is in [person scale](positions-sizes-units.md#person-scale)). Template files are best named `.html`. Each
template fills its box; there are no style fields, so put a background colour or picture on a full-size element in
`backgroundTemplate`. The validator says what to do with the old `foregroundTemplate` and style fields.

## 2. Stylesheets

A game's `stylesheets` lists the names of resources whose files are CSS. They load before the game shows, and style every scene's
templates, so put a game's shared classes, fonts and animations there rather than in each template's `<style>`.

```json
"resources": { "ship-css": { "type": "relative", "target": "ship.css" } },
"stylesheets": ["ship-css"]
```

See [stylesheets](game-data.md#stylesheets) and [resources](game-data.md#resources). The scene renderer has a Stylesheet
tab beside its HTML tabs, which restyles the playing scene without restarting it.

## 3. Rules

A scene's `rules` are triggers and actions: [rules](rules.md) lists them all. Selectors in rules match the elements in
your templates, so give elements `id`s and classes to target.

## 4. Elements

Everything below goes in a template's HTML: each says which template. Floor units run 0 to 100 across the floor's width; floor x and y run 0 to 100
(left to right, back to front).

### Surfaces and where they go

A **surface** is drawn in the floor's perspective, and can reach the screen's edges. Walls and backgrounds are upright,
and an area lies on the floor. Backgrounds and floor areas go in `backgroundTemplate`; walls and `screen-foreground`
stand among the players, so go in `interactionTemplate`. The validator gives an error for a surface in the wrong
template, and warns of an attribute on an element it does nothing for.

| Class                                                    | What it is                                                                            |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `screen-background`                                      | Fills the screen, square on, behind everything. For a scene with no floor or horizon. |
| `screen-foreground`                                      | Fills the screen, square on, in front of the players; lets the pointer through.       |
| `horizon-background`                                     | The furthest backdrop, filling the screen above the horizon.                          |
| `floor-background`                                       | The endless floor plane, from the screen's bottom to the horizon.                     |
| `rear-background`, `left-background`, `right-background` | Upright backdrops behind the walls (default distance 50).                             |
| `rear-wall`, `left-wall`, `right-wall`, `front-wall`     | Upright walls on the floor's edges (default distance 0).                              |

Surfaces paint beneath the rest of their template, back to front: screen background, horizon, floor background,
backgrounds, floor areas, then, in `interactionTemplate`, walls and the screen foreground. The rear and side walls
stand behind every player, and the front wall and screen foreground in front.
A wrapper lets the pointer through to them; never give it `overflow: hidden`.
See [floor surfaces](game-data.md#floor-surfaces).

### Walls and backgrounds

| Attribute                    | Allowed on                                                       | Meaning                                                                                                                                                                                      |
| ---------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data-wall-distance`         | walls, backgrounds, `horizon-background`                         | How far out from the floor's edge it stands, in floor units. Walls: 0. Backgrounds: 50. Horizon: 1000.                                                                                       |
| `data-floor-height`          | walls, backgrounds                                               | Fixes its height in floor units. Otherwise its box's shape sets it: a box a tenth as high as it is wide makes a wall 10 units high.                                                          |
| `data-fill-height`           | walls, backgrounds                                               | Stretches it up to the screen's top.                                                                                                                                                         |
| `data-fill-width`            | `rear-wall`, `front-wall`, `rear-background`                     | Stretches it sideways to both of the screen's edges.                                                                                                                                         |
| `data-fill-edge="near\|far"` | `left-wall`, `right-wall`, `left-background`, `right-background` | With `data-fill-height`, which end reaches the top. Default `far`, which never leaves a gap.                                                                                                 |
| `data-extent-rear`           | side walls and backgrounds                                       | How far back it reaches: floor units behind the floor's back edge, `horizon` (the template's horizon distance) or `rear-wall` (that wall's distance). Default: its own `data-wall-distance`. |
| `data-extent-front`          | side walls and backgrounds                                       | How far forward it reaches: floor units in front of the floor's front edge, or `fill` to the screen's edge. Default: the front edge (0).                                                     |
| `data-extent-left`           | `rear-wall`, `front-wall`, `rear-background`                     | How far left it reaches: floor units out from the floor's left edge, `left-wall` (that wall's distance, so they meet) or `fill` to the screen's left edge. Default: its own distance.        |
| `data-extent-right`          | `rear-wall`, `front-wall`, `rear-background`                     | The same, to the right: floor units, `right-wall` or `fill`.                                                                                                                                 |

- **Keywords.** `rear-wall`, `left-wall` and `right-wall` mean that wall's `data-wall-distance` in the same template;
  `horizon` the template's `horizon-background`'s (1000 without one). A keyword whose surface the template lacks keeps the default.
- **Extents and `fill-width`.** `data-fill-width` is `data-extent-left="fill" data-extent-right="fill"` in one
  attribute; the extents do one side at a time, or end a wall exactly where its neighbour stands. A front `fill` only lengthens a
  wall where the screen is wider than the scene box.
- **A number or a keyword.** The validator warns of any other value, which is ignored.
- **A room.** The spaceship's rear wall is set back (`data-wall-distance="30"`) with `data-extent-left="left-wall"` and
  `data-extent-right="right-wall"`; its side walls (distance 20) run back to it (`data-extent-rear="rear-wall"`) and forward to the screen's edge (`data-extent-front="fill"`).
- **The box.** Where the engine works out a surface's size (a set height, a fill, the floor background) it sizes the box and
  sets `--floor-unit` on it; see [CSS variables](#css-variables-and-scale).

### Floor

| Class or attribute   | Allowed on         | Meaning                                                                                                             |
| -------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `floor-background`   | class              | The floor plane to the horizon: texture it with `--floor-unit`.                                                     |
| `horizon-background` | class              | The sky and what is furthest away; the floor background stops at it. Bring it close to stand a sky behind a forest. |
| `data-floor-depth`   | `floor-background` | How far below the floor the plane lies, in floor units. Default 0.                                                  |

### Floor tiles and areas

| Attribute                   | Allowed on   | Meaning                                                                                                                                                                           |
| --------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data-floor-area="l b r f"` | any element  | Lays the element flat on that floor rectangle (left, back, right, front). `"0 0 100 100"` is the floor. Feet count only where it is drawn. A malformed value makes it no surface. |
| `data-floor-load-bearing`   | a floor area | The area holds a player up: a player who falls there sinks into it, and one falling elsewhere falls behind it.                                                                    |

### Floor-positioned elements

Any element with `data-floor-y` is a floor item: stood on a floor spot, in perspective, and scaled with distance. Size it as it
would appear at the front edge. Floor items go in `interactionTemplate`, where they sort among the players by depth.
No element around one may form a stacking context (an `opacity`, `transform`, `filter` and the like): the validator
gives an error for an inline style that does, and the game warns in the console. Put the property on the floor item
itself. See [floor-placed items](game-data.md#floor-placed-items).

| Attribute                 | Meaning                                                                                                                                                                                                                                                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data-floor-y`            | How far forward it stands: 0 at the back edge, 100 at the front. Its presence makes the element a floor item. Below 0 is behind the floor, towards the horizon (the floor background reaches -1000); past 100 is in front of it. [`item-slide`](special-effects.md#item-slide) moves it, and `data-floor-x` and `data-floor-height` too. |
| `data-floor-x`            | Where across the floor, 0 at the left, 100 at the right. Default: where the layout puts it. `beyond-viewport-left` and `beyond-viewport-right` stand it just out of sight past that edge of the screen at its depth, whatever the screen's shape, for an item to [slide](special-effects.md#item-slide) in from.                         |
| `data-floor-height`       | How high its anchor sits above the floor, in floor units. Default 0.                                                                                                                                                                                                                                                                     |
| `data-floor-anchor`       | The point on it that stands on the spot, in `transform-origin` syntax. Default `center bottom`.                                                                                                                                                                                                                                          |
| `data-floor-thickness`    | The band of floor y a camera player must stand in for their interactions with it to count.                                                                                                                                                                                                                                               |
| `data-floor-rotate`       | Turns it about its upright axis, in degrees. Default 0, facing the front; 90 faces the left edge.                                                                                                                                                                                                                                        |
| `data-floor-player-sized` | Draws it at the players' scale, as calibration sets it: for person-sized items such as doors.                                                                                                                                                                                                                                            |

`data-floor-height` also fixes a wall's or background's height, as above. In a 2D scene these attributes do nothing and
the validator warns; `data-depth`, which came before them, fails validation.

These keywords are only for floor items. In 2D scenes and overlay layers, CSS already puts an element past an edge:
`position: absolute` with `right: 100%` (left), `left: 100%` (right), `bottom: 100%` (top) or `top: 100%` (bottom).

### Floor items that remain visible

A floor item with `data-remain-visible` steps aside, within its range, when something obscures it:

- a camera player's silhouette in front of it;
- the pointer's feet anywhere in the line in front of it;
- an element it is sensitive to, in front of it or on its plane.

It goes to the nearest place in its range that is clear, keeping its margin clear. If nowhere is clear, it stays put. If its range changes so it is outside it, it moves back in.

| Attribute                                                      | Meaning                                                                                                                                              |
| -------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `data-remain-visible`                                          | Turns it on. Its value is `players`, a CSS selector of elements, or both (`players .npc`). Empty means `players`.                                    |
| `data-remain-visible-x`, `-y`, `-z`                            | How far from home it may go on that axis, in floor units, as `min max`. Default `-10 10` across, with no range on any axis. Axes with none stay put. |
| `data-remain-visible-margin`                                   | How clear, in floor units, its new place must be of what obscures it. It is also how close in depth an element counts as on its plane. Default 2.    |
| `data-remain-visible-threshold`                                | How much of its box (0–1) must be covered for it to move. Default 0.1.                                                                               |
| `data-remain-visible-speed`, `data-remain-visible-duration-ms` | How fast it moves, in floor units a second (default 25), or how long each move takes.                                                                |

Its home is where its template puts it. A re-render that keeps that home leaves it where it went. A rule changes the attributes as it changes anything in a template: set state, and write the attribute or its value from it, e.g. `{{#if state.calm}}data-remain-visible{{/if}}`.

It is left alone, and obscures nothing, while it is off screen, hidden (`visibility: hidden`, or opacity 0), or sliding. That covers an `item-slide` and its own moves, until a frame after the slide ends. An item that has just stopped waits one check, about 100 ms, before moving again, so an item it settled over moves first.

### CSS variables and scale

| Name                      | What it is                                                                                                                                                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--floor-unit`            | Set by the engine on a surface whose box it sizes: the pixels a floor unit takes there. Size textures with it, eg. `background-size: calc(var(--floor-unit) * 20)`. A box the author's shape sizes has none.                                             |
| `{{scale.metre}}` and kin | Person-scale sizes in floor units from the calibrated floor, eg. `data-floor-height="{{scale.chest}}"`. [Person scale](positions-sizes-units.md#person-scale) lists them: `metre`, `metreDeep`, `person`, `knee`, `waist`, `chest`, `door`, `doorWidth`. |
| `--metre`                 | Not built in: the spaceship sets `--metre: calc(1cqw * {{scale.metre}})` on its outer element to size items in metres.                                                                                                                                   |

### Other classes

| Class               | Meaning                                                                                |
| ------------------- | -------------------------------------------------------------------------------------- |
| `takesClicks`       | Takes the pointer, so it covers what is beneath; decoration otherwise lets it through. |
| `mouse-feet-avatar` | Set by the engine on the pointer's feet in `mouse-feet`; restyle it in a stylesheet.   |

### Videos

A `<video>` is an element like any other: on a wall, or a floor item. It needs an `id`, a size, and `muted` to play by
itself. Its own attributes are `data-video-delay` (play after that many milliseconds), `data-video-start` (start that many seconds in) and
`data-video-completes-scene` (completes the challenge, or finishes a reset, when it ends). See [videos](videos.md).

### Caricatures

A figure of several images that speaks is a `div` with `data-caricature`, whose parts attach to each other's edges.
Give it `data-floor-y` to stand it on the floor like any item. See [caricatures](game-data.md#caricatures).

### Player attachments

Something every player wears, such as a jetpack, is a `<template>` with `data-player-attachment="torso"` in the
`interactionTemplate`. Its first element is copied onto each camera player, centred on their torso a little over a
third of the way down their silhouette, inside the player's own wrapper. So it sorts among the floor items with them,
mirrors with their image, and goes with them when an effect moves them. With `mouse-feet`, the copy stands over the
pointer's feet, at a body about four footprints tall.

```html
<template data-player-attachment="torso">
  <div class="jetpack"><img src="{{resources.jetpack}}" alt="" /><i class="jet"></i></div>
</template>
```

Each copy is given:

- `--player-height`: the player's height, as a % of their image's height (or in pixels at the pointer's feet). Size the
  copy by height, eg. `height: calc(var(--player-height) * 0.3)`, as a % in `width` would measure the width instead.
- `data-on`: the ids of the [floor areas](#floor-tiles-and-areas) the player stands on, separated by spaces, so CSS can
  change it as they move: `.jetpack[data-on~="beyond-ledge"] .jet { display: block; }`. Only floor areas with an `id`
  count.

A copy is made once per player, when the scene shows, and is removed when no shown scene has the template.

### Set by the engine

You may select on, but don't write, `data-scene-scope` (marks a scene's root), `data-scene-run`, `data-spawned` (a spawned copy), `data-airborne` and `data-cursor` on the mouse-feet avatar, `data-qr-visible` on an element on a [QR code](camera-mode.md#qr-codes), `data-speaking` on a [caricature](game-data.md#caricatures) while it speaks (`paused` while paused), and `data-on`, `--player-height` and the `player-attachments` layer of a [player attachment](#player-attachments).
