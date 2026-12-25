# Rules

A scene's behaviour is data: a list of **rules** in its component. Each rule says what makes it fire (a trigger), whether
it should (a condition), and what happens (actions). This page lists every trigger and action, with where to read
more. [Game data](game-data.md#rules) explains how they behave.

```json
{
  "on": { "interact": "foot-enter", "target": "#door", "holdMs": 500 },
  "if": "state.key",
  "do": [{ "effect": "highlight", "target": "#door", "sequence": [] }, { "set": { "open": "true" } }]
}
```

## A rule's keys

| Key  | What it does                                                                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `on` | The trigger: what makes the rule fire. One of the [triggers](#triggers) below.                                                       |
| `if` | Optional. An [expression](#expressions): the rule is skipped when it is false. It is checked when the rule fires, not after a delay. |
| `do` | The [actions](#actions), all started in order, together. To run them one after another, use a [series](#groups).                     |

`delayMs` and `name` belong to each action, not the rule: see [every action](#every-action).

## Triggers

| Trigger              | Fires                                                                                                                                    | Detail                                                                           |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `interact`           | When a player, or the mouse, interacts with the elements `target` matches. Also takes `within`, `threshold`, `includeCovered`, `holdMs`. | [Interactions](game-data.md#interactions), [player tracking](player-tracking.md) |
| `animationEnd`       | When a CSS animation of that name ends on a matching `target`.                                                                           | [Template CSS animations](special-effects.md#template-css-animations)            |
| `transitionEnd`      | When a CSS transition of that property ends on a matching `target`.                                                                      | [Template CSS animations](special-effects.md#template-css-animations)            |
| `effectEnd`          | When an effect finishes (not when stopped, or ended by its scene closing). `target` limits it to an element.                             | [Effect end trigger](special-effects.md#effect-end-trigger)                      |
| `when` (and `forMs`) | When an expression turns from false to true; with `forMs`, once it has stayed true that long.                                            | [Edge-triggered rules](#edge-triggered-rules)                                    |
| `every`              | Repeatedly while the scene shows, every that many milliseconds (a number or an expression), at least 50 ms apart.                        | [Rules](game-data.md#rules)                                                      |
| `after`              | Once, that many milliseconds after the scene is shown and its templates have rendered.                                                   | [Rules](game-data.md#rules)                                                      |
| `start`              | When the scene is shown, once its templates have rendered, so its actions find the elements they act on.                                 | [Rules](game-data.md#rules)                                                      |
| `actionStart`        | When a named action starts, in any shown scene.                                                                                          | [Named actions](game-data.md#named-actions-and-raised-events)                    |
| `actionEnd`          | When a named action ends, in any shown scene; `target` limits it to the element it ended with.                                           | [Named actions](game-data.md#named-actions-and-raised-events)                    |
| `raised`             | When a `raise` action raises the event, in any shown scene.                                                                              | [Named actions](game-data.md#named-actions-and-raised-events)                    |
| `video` and `passes` | Each time the video's position goes from before `passes` seconds to at or after it.                                                      | [Video triggers](videos.md#triggers)                                             |
| `qr`                 | As QR codes appear, disappear, cover an element or come near one, or stop.                                                               | [QR triggers](#qr-triggers)                                                      |
| `outOfBounds`        | When a 2.5D item `target` matches goes outside an area, once per element.                                                                | [Out of bounds trigger](special-effects.md#out-of-bounds-trigger)                |
| `manual`             | When the games master fires that manual trigger from the HUD menu.                                                                       | [Manual triggers](#manual-triggers)                                              |

### Interactions

`interact` takes one interaction or a list of them:

| Interactions                                                        | Fire                                                                               |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `click`, `mouse-enter`, `mouse-exit`                                | From the mouse or another pointer.                                                 |
| `hand-enter`, `foot-enter`, `head-enter`, `body-enter`, `any-enter` | When a camera player's body part comes over the element.                           |
| `hand-exit`, `foot-exit`, `head-exit`, `body-exit`, `any-exit`      | When it leaves again.                                                              |
| `jump`, `jump-from`, `jump-onto`                                    | As a player lands: they took off from and landed on it, took off from it, or onto. |
| `near-enter`, `near-exit`                                           | As a player comes within `within` of the element, or leaves it.                    |

### Edge-triggered rules

A `when` rule fires on the change from false to true, not while the expression stays true, and works again after it
has gone false. It sees state and game changes, so it follows `state`, `game.players` and
[video state](videos.md#video-state-for-rules-and-templates). What already holds when a scene is shown counts.

### Manual triggers

A scene's `manualTriggers` are fired by the games master from the [HUD menu](game-play.md#manual-triggers), for when
the camera misses something or a moment needs starting by hand:

```json
"manualTriggers": [
  { "id": "npc-play", "name": "Play NPC video", "order": 1 },
  { "id": "door", "name": "A player is near the door", "overrides": [{ "interact": "near", "target": "#door" }] }
],
"rules": [
  { "on": { "manual": "npc-play" }, "do": [{ "play": "#npc" }] },
  { "on": { "interact": "near-enter", "target": "#door", "within": 10 }, "do": [{ "raise": "door-open" }] }
]
```

| Key         | Meaning                                                                                                                                               |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`        | Unique in the scene. Rules fire on it with `{ "manual": "<id>" }`.                                                                                    |
| `name`      | What the menu shows.                                                                                                                                  |
| `order`     | Optional. Sorts it in the menu, lowest first; those without one come after a break, in the order given.                                               |
| `overrides` | Optional. Presence conditions it can force on or off: `interact` (`near`, `hand`, `foot`, `head`, `body`, `any`) and the `target` selector rules use. |

**Fire once** starts the trigger's `manual` rules, and the `-enter` rules of its overrides, without changing anything
else. A `manual` rule fires for no element, so `event` means nothing in it.

A trigger with `overrides` can also be **Set on**, **Set off** or **Cleared**. While a condition is set, rules see the
override, not the camera: the camera's own enter and exit events for it are ignored, though the menu still shows what
the camera detects. What rules act on is the override if there is one, otherwise what the camera detects
(`override ?? detected`), so an override of off wins over a player standing there. Setting or clearing an override
fires the `-enter` or `-exit` rules once if it changes what rules act on. Overrides last until cleared, or until their
scene closes; a reset keeps them.

When the game loads, a duplicate `id`, a missing `name`, an empty `overrides` list, a `manual` rule naming a trigger
the scene doesn't have, or an override no `-enter` or `-exit` rule of the scene listens for (same group and `target`)
stops it loading.

### QR triggers

A `qr` trigger fires once for each code (and each element `target` matches) as its condition starts to hold, and again
only after it has stopped. `event.qr.text` is the code's text and `event.qr.index` its place in `game.qr.texts` (-1
once it has gone); for the kinds with a `target`, `event.id` is the element's. See [QR codes](camera-mode.md#qr-codes).

| `qr`        | Fires as                                                                                | Also takes                                |
| ----------- | --------------------------------------------------------------------------------------- | ----------------------------------------- |
| `appear`    | A code is read.                                                                         | `code`, `forMs`                           |
| `disappear` | A code has gone: unseen for the scene's `holdMs`.                                       | `code`, `forMs`                           |
| `obscure`   | A code covers part of an element: any of it, or at least `threshold` (0–1) of its area. | `target` (needed), `threshold`, `still`   |
| `near`      | A code comes `within` that % of the scene's width of an element's centre.               | `target`, `within` (both needed), `still` |
| `reveal`    | A code that covered an element (as for `obscure`) no longer does, or has gone.          | `target` (needed), `threshold`            |
| `leave`     | A code that was near an element (as for `near`) no longer is, or has gone.              | `target`, `within` (both needed)          |

`code` limits it to codes with that text, or matching `/pattern/flags`. `forMs` waits until the condition has held that
long without a break (for `disappear`, after the code has gone, for up to 60 s, as gone codes are forgotten then; for
`reveal` and `leave`, after the condition stopped, and coming back first calls it off). With `still`, the code must also keep still while it
waits: moving more than `qrStillWithin` ([configuration](configuration.md)) starts the wait again.

## Actions

| Action              | What it does                                                                                       | Detail                                                        |
| ------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| `set`               | Sets state keys to the values of expressions, all worked out from the state before the action.     | [State](game-data.md#state)                                   |
| `resetState`        | Returns the scene's state to `initialState`.                                                       | [State](game-data.md#state)                                   |
| `completeChallenge` | Solves this scene's challenge (challenge scenes only).                                             | [Rules](game-data.md#rules)                                   |
| `answer`            | Submits an expression's value as the challenge's answer (challenge scenes only).                   | [Rules](game-data.md#rules)                                   |
| `resetChallenge`    | Makes this scene's challenge unsolved again, and resets its scenes' state (challenge scenes only). | [Rules](game-data.md#rules)                                   |
| `enterStage`        | Opens a stage, unless it is locked or completed.                                                   | [Rules](game-data.md#rules)                                   |
| `finishReset`       | Reveals the scene this reset scene stands in for (reset scenes only).                              | [Reset scenes](game-data.md#reset-scenes)                     |
| `sound`             | Plays a sound resource, or its `start` to `stop`, or `loop`s it; `fadeInMs`, `stopWithScene`.      | [Sounds](game-data.md#sounds)                                 |
| `stopSound`         | Stops the sounds rules are playing from a resource, falling silent over `fadeMs` if given.         | [Sounds](game-data.md#sounds)                                 |
| `reward`            | Shows a celebration from the middle of the game, an element (`target`) or players (`players`).     | [Rewards](special-effects.md#rewards)                         |
| `spawn`             | Adds a copy of a `<template>`'s element to the element `into` selects.                             | [Spawn and despawn](game-data.md#spawn-and-despawn)           |
| `despawn`           | Removes the spawned copies a selector matches.                                                     | [Spawn and despawn](game-data.md#spawn-and-despawn)           |
| `raise`             | Raises a named event, for `raised` rules in every shown scene.                                     | [Named actions](game-data.md#named-actions-and-raised-events) |
| `series`            | Runs its actions one after another.                                                                | [Groups](#groups)                                             |
| `parallel`          | Runs its actions together, ending with the last.                                                   | [Groups](#groups)                                             |
| `play`              | Plays videos, from `from` seconds if given. Ends when they reach their end.                        | [Video actions](videos.md#actions)                            |
| `pause`             | Pauses videos.                                                                                     | [Video actions](videos.md#actions)                            |
| `resume`            | Plays paused videos on from where they are.                                                        | [Video actions](videos.md#actions)                            |
| `seek`              | Moves videos to `to` seconds; `skipPasses` stops the points jumped over firing `passes` rules.     | [Video actions](videos.md#actions)                            |
| `load`              | Downloads a resource into the cache, so a later scene has it at once.                              | [Resources and caching](videos.md#resources-and-caching)      |
| `unload`            | Lets go of a resource the cache holds in memory.                                                   | [Resources and caching](videos.md#resources-and-caching)      |
| `clue`              | Shows a clue scroll, in place of any showing.                                                      | [Clue scrolls](game-data.md#clue-scrolls)                     |
| `dismissClue`       | Hides the clue scroll showing.                                                                     | [Clue scrolls](game-data.md#clue-scrolls)                     |
| `speak`             | Makes caricatures speak, saying `audio` (or its `audioStart` to `audioStop`), then showing `clue`. | [Caricatures](game-data.md#caricatures)                       |
| `stopSpeaking`      | Stops caricatures speaking, and their sound.                                                       | [Caricatures](game-data.md#caricatures)                       |
| `pauseSpeaking`     | Pauses caricatures speaking, and their sound; their parts rest.                                    | [Caricatures](game-data.md#caricatures)                       |
| `resumeSpeaking`    | Resumes caricatures' paused speech, and their sound.                                               | [Caricatures](game-data.md#caricatures)                       |
| `qrScanning`        | Turns reading QR codes on (`true`) or off (`false`) for this showing of the scene.                 | [QR codes](camera-mode.md#qr-codes)                           |
| `startWeather`      | Starts weather, or changes its intensity and extent, for this showing of the scene.                | [Weather](weather.md#actions)                                 |
| `stopWeather`       | Stops one type of weather, fading out over `fadeMs`.                                               | [Weather](weather.md#actions)                                 |
| `clearWeather`      | Stops all weather, declared weather included.                                                      | [Weather](weather.md#actions)                                 |
| `effect`            | Runs a special effect, named below.                                                                | [Special effects](special-effects.md)                         |

### Effects

An `effect` action takes the effect's name and its own keys. Item effects act on elements (`target`); player effects
act on `players`, which [player tracking](player-tracking.md#choosing-players) explains.

| Effect             | What it does                                          | Detail                                                            |
| ------------------ | ----------------------------------------------------- | ----------------------------------------------------------------- |
| `quake`            | Shakes elements.                                      | [Quake](special-effects.md#quake)                                 |
| `item-fall`        | Drops elements off the screen.                        | [Item fall](special-effects.md#item-fall)                         |
| `item-move`        | Moves elements between two positions.                 | [Item move](special-effects.md#item-move)                         |
| `item-slide`       | Slides 2.5D elements across, into or up the scene.    | [Item slide](special-effects.md#item-slide)                       |
| `item-spin-away`   | Spins elements away.                                  | [Item spin away](special-effects.md#item-spin-away)               |
| `item-static`      | Covers elements in static.                            | [Item static](special-effects.md#item-static)                     |
| `highlight`        | Steps elements through filters, shadows and outlines. | [Highlight](special-effects.md#highlight)                         |
| `player-fall`      | Drops players, into a floor or a pit.                 | [Falling](special-effects.md#falling)                             |
| `player-spin-away` | Spins players away.                                   | [Spin away](special-effects.md#spin-away)                         |
| `player-invisible` | Hides players.                                        | [Invisible and visible](special-effects.md#invisible-and-visible) |
| `player-visible`   | Shows players again.                                  | [Invisible and visible](special-effects.md#invisible-and-visible) |
| `player-static`    | Covers players in static.                             | [Static](special-effects.md#static)                               |
| `player-freeze`    | Stops players following their movements.              | [Freeze and unfreeze](special-effects.md#freeze-and-unfreeze)     |
| `player-unfreeze`  | Lets frozen players move again.                       | [Freeze and unfreeze](special-effects.md#freeze-and-unfreeze)     |
| `player-restore`   | Brings back players an effect removed.                | [Restore](special-effects.md#restore)                             |
| `stop`             | Stops an effect that is running.                      | [Stopping an effect](special-effects.md#stopping-an-effect)       |

### Every action

| Key       | What it does                                                                                                                                                                                   |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `delayMs` | Milliseconds to wait before it happens: a number or an [expression](#expressions). In a plain `do` list, later actions don't wait; in a series they do. See [delay](special-effects.md#delay). |
| `name`    | Names the action, so rules can follow it with `actionStart` and `actionEnd`. See [named actions](game-data.md#named-actions-and-raised-events).                                                |

### Groups

`series` runs its actions one after another, each starting when the one before has ended, so `play` or an effect can
be waited for. `parallel` runs them together. Both nest, and take `delayMs` and `name`. See
[series and parallel groups](game-data.md#series-and-parallel-groups).

```json
{ "series": [{ "play": "#intro" }, { "effect": "item-fall", "target": "#screen" }, { "completeChallenge": true }] }
```

## Expressions

`if`, `when`, `set`, `answer`, and the times (`every`, `after`, `delayMs`, `durationMs`) can be
[filtrex](filtrex.md) expressions over `state`, `data`, `game`, `event` and `scale`. See also
[expressions](game-data.md#expressions).

## Checks

The game's data is checked when it loads: a bad expression or selector, a negative time, or an action in the wrong kind
of scene stops it loading, naming the scene and rule. [Game data](game-data.md#rules) lists what is checked.
