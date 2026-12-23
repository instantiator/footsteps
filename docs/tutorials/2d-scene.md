# A 2D scene

This tutorial builds a runner played with the camera: snowballs roll along the ground and bats swoop at head height,
and the player jumps and ducks to keep clear of them until the score is reached. It covers the camera avatar and its
mouse fallback, how players are drawn among a scene's layers, spawning copies of a template,
body-part interactions, timers, effects that move things, a series of actions, and a countdown before each run. It follows the "Warm-up" stage of the **Demo scenes** game's
Jump and duck; every snippet is quoted from `public/games/rules-demo.json` and `public/games/rules-demo/jump-and-duck/`.

Start from [your first game](your-first-game.md) and [a scene without a camera](scene-without-camera.md), which
cover the game's structure, rules and state. [Camera mode](../camera-mode.md) explains what the camera does.

## Step 1: the camera, with the mouse as a fallback

```json [public/games/rules-demo.json]
"scene": "2D",
"avatar": { "mode": "camera", "fallback": "mouse", "preview": false },
```

These go on the stage's challenge scene. The Demo scenes game is 2.5D and mouse-played as a whole, so this scene sets its
own modes; a whole game can set them in `modules` instead.

- `"mode": "camera"` plays with the player's silhouette, cut out of the webcam picture and drawn into the game.
- `"fallback": "mouse"` lets the game start without a camera, played with the mouse instead. Its landing page shows no
  camera icon, and offers "Play without the camera", which opens the game with `?noCamera=true`. Leave out the
  fallback to require the camera ([scene and avatar modes](../game-data.md#scene-and-avatar-modes)).
- `"preview": false` hides the small webcam preview in the corner; the runner shows the player full size anyway.

Write rules for both: each trigger below names a camera interaction and a mouse one.

**Look for:** the landing page asks for the camera. Grant it, or tick "Play without the camera".

## Step 2: the layers

Each scene draws into three layers, from a template for each: `backgroundTemplate` at the back, `interactionTemplate`
in the middle, and `overlayTemplate` in front ([layers](../game-data.md#layers)). The camera's players are drawn in the
interaction layer, behind its template's content, so in a 2D scene:

- the background is behind the players;
- what they interact with, such as the obstacles, is in front of them, unless you give it a negative `z-index`;
- the overlay, for scores and messages, is in front of everything, weather included.

The run keeps everything, its score and message too, in one interaction template:

```json [public/games/rules-demo.json]
"interactionTemplate": {
  "sourceType": "relative",
  "templateSource": "rules-demo/jump-and-duck/run.html"
}
```

Its screen is see-through, so the player shows behind the obstacles.

```css [public/games/rules-demo/jump-and-duck/jump-and-duck.css]
/* The run: see-through, so the player's camera image shows behind the obstacles */
.jd-run {
  background: linear-gradient(#14213d33, #3a506b33);
}

.jd-ground {
  position: absolute;
  inset: 92% 0 0;
  background: #f1faee;
  pointer-events: none;
}
```

The template has the ground, a status line, a message for the end of the run, somewhere for obstacles to go, and a
`<template>` for an obstacle, which the rules copy:

<!-- prettier-ignore -->
```html [public/games/rules-demo/jump-and-duck/run.html]
<div class="jd-screen jd-run">
  <div class="jd-ground"></div>
  <p id="jd-status" class="jd-status">Score {{state.score}} of {{data.target}} · Lives {{state.lives}}</p>
  {{#if state.over}}<p id="jd-message" class="jd-message">{{#if state.won}}You made it!{{else}}Ouch! Back to the start…{{/if}}</p>{{/if}}
  <div id="jd-lanes"></div>
  <template id="jd-obstacle"><div class="jd-obstacle {{#if state.high}}jd-bat{{else}}jd-snowball{{/if}}"></div></template>
</div>
```

A scene lets the pointer through, except on controls and the elements its rules target, such as the obstacles, so the
ground and text never cover what's beneath them for the mouse
([what can be clicked or touched](../game-data.md#what-can-be-clicked-or-touched)). Their `pointer-events: none`
makes sure of it.

A `<template>` isn't shown. Its content is rendered with the rest of the template, so `state.high` picks the
obstacle's kind. Each copy waits off the right edge, at its height: snowballs low, bats high.

```css [public/games/rules-demo/jump-and-duck/jump-and-duck.css]
.jd-obstacle {
  position: absolute;
  left: 110%;
  transform: translate(-50%, -50%);
}

/* A snowball: low, where only a jump clears it */
.jd-snowball {
  top: 82%;
…
/* A bat: high, where only a duck clears it */
.jd-bat {
  top: 22%;
```

**Look for:** open the warm-up. You stand in front of a dim evening sky, with the ground at your feet. No obstacles
yet: they're off the screen.

## Step 3: the scene's data and state

The scene's `data` holds the numbers the rules use, so they're easy to tune. Its state holds the score and lives, and
`hit` names the last obstacle that cost a life.

```json [public/games/rules-demo.json]
"data": {
  "target": 15,
  "baseMs": 4000,
  "minMs": 2500,
  "speedUp": 50
},
"initialState": {
  "score": 0,
  "lives": 3,
  "hit": "",
  "over": false,
  "won": false
},
"resetStateOnShow": true,
```

## Step 4: spawn the obstacles and send them across

An `every` rule adds an obstacle every one and a half to two and a half seconds, which leaves a player who has just
been hit time to jump or duck for the next. `random(0, 1) < 0.5` picks its kind, and
[`spawn`](../game-data.md#spawn-and-despawn) adds a copy of the template to `#jd-lanes`. As the `set` comes first in
the rule, the copy is rendered with it.

```json [public/games/rules-demo.json]
{
  "on": {
    "every": "random(1500, 2600)"
  },
  "if": "not state.over",
  "do": [
    {
      "set": {
        "high": "random(0, 1) < 0.5"
      }
    },
    {
      "spawn": "#jd-obstacle",
      "into": "#jd-lanes",
      "name": "obstacle"
    }
  ]
},
```

- `every` can be an [expression](../game-data.md#expressions), worked out again each time, so the gaps vary.
- The spawn is [named](../game-data.md#named-actions-and-raised-events), so a rule can follow it ending, as the copy
  arrives.

As each copy arrives, an `item-move` [effect](../special-effects.md#item-move) sends it across the scene. The target
`"event"` means the element the rule fired for: here, the copy that has just arrived. The move goes from where the
copy is to 120% of the scene's width to the left, at its own height
([coordinates](../special-effects.md#coordinate-system)).

```json [public/games/rules-demo.json]
{
  "on": {
    "actionEnd": "obstacle"
  },
  "do": [
    {
      "effect": "item-move",
      "target": "event",
      "end": {
        "by": {
          "left": -120,
          "top": 0
        }
      },
      "durationMs": "max(data.minMs, data.baseMs - state.score * data.speedUp)"
    }
  ]
},
```

`durationMs` is worked out as the effect starts, so the crossing speeds up as the score rises, down to `minMs`.

When an obstacle reaches the far side, an `effectEnd` rule removes it with `despawn`:

```json [public/games/rules-demo.json]
{
  "on": {
    "effectEnd": "item-move",
    "target": ".jd-obstacle"
  },
  "do": [
    {
      "despawn": "event"
    }
  ]
},
```

Copies also go when the run resets, so each run starts clear.

**Look for:** snowballs roll along the ground, and bats fly across at head height, faster as the run goes on.

## Step 5: body-part interactions

A camera player interacts with an element when part of their silhouette covers it
([how interactions work](../camera-mode.md#how-interactions-work)). A snowball costs a life when it touches the
player's body; a bat when it touches their head. So the player jumps to let snowballs pass beneath them, and ducks
under bats.

```json [public/games/rules-demo.json]
{
  "on": {
    "interact": ["body-enter", "mouse-enter"],
    "target": ".jd-snowball",
    "threshold": 0.1
  },
  "if": "not state.over and state.hit != event.id",
  "do": [
    {
      "set": {
        "lives": "state.lives - 1",
        "hit": "event.id"
      }
    },
    {
      "sound": "pop"
    },
    {
      "despawn": "event"
    }
  ]
},
{
  "on": {
    "interact": ["head-enter", "mouse-enter"],
    "target": ".jd-bat",
    "threshold": 0.3
  },
```

- `despawn: "event"` pops the obstacle that hit. It goes just after the rule, so `state.hit` remembers it until then:
  an obstacle costs one life however often the player brushes against it.
- `threshold` is how much of the body part must be inside the element: a tenth of the body for a snowball, which is
  small next to a whole silhouette, and almost a third of the head for a bat.
- `mouse-enter` is the mouse's stand-in: moving the pointer onto an obstacle costs a life too, so the mouse player
  keeps the pointer clear.
- The target is a class, so one rule covers every snowball, however many have been spawned.

Jump and duck needs no jump interaction, as a jump is just keeping clear. When a jump itself should do something, use
`jump`, `jump-from` or `jump-onto` ([jumps](../camera-mode.md#jumps)).

**Look for:** a snowball that hits you pops, and the lives count drops. With `?debug=true`, each player is tinted,
with their head, hands and feet marked, so you can see what the camera thinks is touching what
([debugging](../camera-mode.md#debugging)).

## Step 6: timers, winning and losing

An `every` rule adds a point a second while the run lasts:

```json [public/games/rules-demo.json]
{
  "on": {
    "every": 1000
  },
  "if": "not state.over",
  "do": [
    {
      "set": {
        "score": "state.score + 1"
      }
    }
  ]
},
```

Two `when` rules end the run. Reaching the target stops the obstacles with the `stop`
[effect](../special-effects.md#stopping-an-effect), which puts them back off the screen where the template has them.
Then a [series](../game-data.md#series-and-parallel-groups) plays the fanfare and fireworks together, and once both
have finished, completes the challenge:

```json [public/games/rules-demo.json]
{
  "on": {
    "when": "state.score >= data.target and not state.over"
  },
  "do": [
    {
      "set": {
        "over": "true",
        "won": "true"
      }
    },
    {
      "effect": "stop",
      "target": ".jd-obstacle",
      "stop": "item-move"
    },
    {
      "series": [
        {
          "parallel": [
            {
              "sound": "fanfare"
            },
…
        {
          "completeChallenge": true
        }
      ]
    }
  ]
},
```

Running out of lives does the same, but after a pause for its message, resets the challenge for another go:

```json [public/games/rules-demo.json]
{
  "on": {
    "when": "state.lives <= 0 and not state.over"
  },
…
    {
      "resetChallenge": true,
      "delayMs": 1500
    }
```

## Step 7: a countdown before each run

A **reset scene** shows in place of its scene until one of its rules finishes it
([reset scenes](../game-data.md#reset-scenes)). Until then, the run's rules and timers wait. Both runs use the demo's
shared **grid reset**, named in the game's `resetScenes` and asked for by name:

```json [public/games/rules-demo.json]
"resetScene": "start"
```

It has `"showOn": "every-show"`, so it comes back each time the run starts, including after `resetChallenge`. The player
stands on Start (or puts the mouse on it), and the reset counts down from 3 with a tick each second before finishing:

```json [public/games/rules-demo.json]
"on": { "every": 1000 },
"if": "state.ready and state.count > 0",
"do": [{ "set": { "count": "state.count - 1" } }, { "sound": "tick" }]
```

**Look for:** Start, then 3, 2, 1, then the run. Lose all your lives, and after "Ouch! Back to the start…" the grid
returns. Reach 15, and fireworks.

## Next

- [A 2.5D scene](2-5d-scene.md): scenes on the floor, where players walk among the items.
- [Special effects](../special-effects.md): effects on items and players, such as making a player fall or spin away.
- [Camera mode](../camera-mode.md): what the player sees, and how players are tracked.
- [Videos](../videos.md): cut-scenes, and videos placed in a scene, played by rules.
