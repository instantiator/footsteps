# ADR 0014: Weather effects

- Status: Accepted
- Date: 2026-12-09

## Context

Scenes want weather: dark, rain, snow, fog of war, smoke, lightning and floating sparks. Each type has an intensity
from 0 to 1, and a scene can have several types at once. A scene declares its weather, and rules can start, stop or
clear it. In 2.5D, players have to walk through the weather: rain in front of a player who is far back, and behind a
player who is near the front. Flashing effects must be safe for photosensitive players.

## Options considered

### Drawing

| Option                                     | Fits the floor and depth                                | Size         | Verdict                       |
| ------------------------------------------ | ------------------------------------------------------- | ------------ | ----------------------------- |
| Our own Canvas 2D particles                | yes; particles live in floor coordinates                | a few files  | **chosen**                    |
| tsParticles                                | no idea of a floor, depth bands or snow settling        | about 100 kB | we would fight it             |
| DOM elements per particle (as `Spawns.ts`) | yes, but each particle is a layout and compositing cost | none         | too slow beyond a few hundred |
| WebGL                                      | yes                                                     | more code    | not needed at these counts    |

### Layering in 2.5D

Players sit in `.depthStack`, with a z-index taken from their depth on the floor (`depthZIndex`). Weather has to
interleave with them.

- **One canvas in front of everything**: rain would fall in front of a player at the back. Rejected.
- **A canvas per depth band** (chosen): five bands of 20 floor units. Each band's canvas has the z-index of its front
  edge, so it is drawn in front of players within or behind it. There are also two more canvases: one behind the
  floor (below the walls) and one in front of it. Finer bands cost more fill rate. Coarser bands put weather visibly in
  front of a player who is a little too far back.

In 2D there is no depth, so there are two canvases, one behind the players and one in front of them.

### Where rules read the weather

- **`game.weather.<type>`** (chosen): it sits next to `game.qr` and `game.players`. It lasts only for the session and
  needs no change to the expression engine.
- **A new `weather` root**: matches the prompt's `weather.rain`. It needs a fifth root in the expression context, the
  template data and the docs.

## Decision

Weather is drawn by our own Canvas 2D particle simulation, in depth bands in 2.5D, and in two layers in 2D. `dark` and
lightning are a CSS `filter` on the scene, so they dim the players too, but not the HUD. Fog of war is one canvas on
top of the scene, with holes cut out where the players are.

`game.weather.<type>` is 0 when that type is off, and its intensity when it is on. Weather that a rule starts lasts for
the rest of this showing of the scene, the same way `qrScanning` does.

**Safe mode** is on when the OS asks for reduced motion, or the player turns on the photosensitivity flag. Safe mode
spaces flashes at least 4 s apart, ramps them softly and caps how bright they get. It scales `dark` by 0.6, to make up
for the fewer flashes that light the scene. It halves particle counts. It also stretches any other effect that would
flash more than three times a second.

## Consequences

- No new dependency, at the cost of a simulation we maintain ourselves. Pools are capped for each type.
- Seven full-scene canvases can each cost fill rate in 2.5D. The device pixel ratio is capped at 1. If frames slow,
  move the work to an OffscreenCanvas in a worker, or use fewer bands.
- A player is covered by the weather in their own band. That is right for smoke, which should hide the ankles, and
  barely visible for rain.
- Weather is never saved, and `resetState` doesn't touch it.
