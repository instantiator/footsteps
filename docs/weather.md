# Weather

How a game makes a scene dark, rainy, snowy, foggy, smoky, stormy or full of sparks. A scene can declare its weather, and
[rule actions](rules.md) start and stop it. Rules and templates can read what is on screen. In a 2.5D scene, players
walk through the weather. Why it is built this way is in [ADR 0014](ADRs/0014-weather-effects.md); the rules demo's
Weather stage cycles through every type.

## Types

Each type has an intensity from 0 (off) to 1. A scene shows one of each type at a time, and any number of types together.

| `type`   | What it looks like                                                                                                              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `dark`   | The scene dims towards black (the HUD is not dimmed).                                                                           |
| `rain`   | Streaks that fall at about 10°, with a small splash where each lands.                                                           |
| `snow`   | Flakes that fall at their own speeds, drift in gusts, and settle on the floor before melting.                                   |
| `fog`    | Fog of war: the scene is covered, and clear around each player (the pointer, in the mouse modes). `fog` is the JSON name.       |
| `smoke`  | Soft grey puffs that drift along the floor, at ankle to shin height.                                                            |
| `stormy` | Lightning, and nothing else: each flash briefly cancels `dark` and washes the scene white. A storm is `rain`, `dark`, `stormy`. |
| `sparks` | Glowing warm specks that wander and twinkle, like fireflies or dust in a sunbeam.                                               |

## Intensity

The numbers are constants in `src/components/core/weather/WeatherProfiles.ts`, and are untuned on a real camera.

| Type     | At 0.1 / 0.5 / 1                                                                                                                                                                                                                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rain`   | 1 / 150 / 1200 drops a second (`1200 × intensity³`). Heavier rain falls faster. At most 1500 drops at once.                                                                                                                                                                                                                  |
| `snow`   | 9 / 106 / 300 flakes a second. No wind to 0.6; gusts above it, strong gusts above 0.8, with flakes starting upwind so the wind brings snow in from its side; a white-out (up to 0.6 alpha) from 0.85. Settled flakes melt over 4–10 s.                                                                                       |
| `sparks` | 25 / 125 / 250 sparks (`250 × intensity`), each living 3–8 s.                                                                                                                                                                                                                                                                |
| `smoke`  | Reaches 0.02 / 0.1 / 0.35 m (ankle at 0.5, shin at 1) by the player's [floor size](camera-mode.md#calibrating-the-floor), 4 m if unset; in 2D, 4% of the scene's height at 0.5 and 12% at 1.                                                                                                                                 |
| `fog`    | How far players see, as a fraction of the floor's diagonal: 0.2 gives 0.9, 0.4 gives 0.66, 0.6 gives 0.33, 0.8 gives 0.1, and 1 gives 0. Players themselves are half-covered at 1.                                                                                                                                           |
| `dark`   | Black at the intensity: 0.7 leaves 30% of the light.                                                                                                                                                                                                                                                                         |
| `stormy` | Flashes at random, as storms do: at least 1 s apart, then a wait averaging `2.5 / intensity` seconds (about 3 s at 0.8), mostly short with now and then a long lull. The wait follows the intensity as it eases in, so a storm flashes within a few seconds of starting. Each flash ramps up in 60 ms and fades over 260 ms. |

## Extents

In 2.5D, `extent` says where on the floor the weather reaches. Each side takes a keyword or a number of
[floor units](positions-sizes-units.md):

```json
"extent": { "left": "fill", "right": "fill", "rear": "horizon", "front": "fill" }
```

| Side    | Keywords               | When missing                                                 |
| ------- | ---------------------- | ------------------------------------------------------------ |
| `left`  | `left-wall`, `fill`    | The left wall if the scene has one, else the screen's edge.  |
| `right` | `right-wall`, `fill`   | The right wall if the scene has one, else the screen's edge. |
| `rear`  | `rear-wall`, `horizon` | The rear wall if the scene has one, else the horizon.        |
| `front` | `fill`                 | The bottom of the screen.                                    |

`fill` reaches the screen's edge (left, right and front), `horizon` the horizon, and a number that many floor units beyond the floor on that
side. A wall keyword for a wall the scene lacks falls back to the default. Smoke with no extent covers the floor only.
**In 2D, extents are ignored**: weather covers the scene box, and the "floor" (where rain splashes, snow settles and
smoke sits) is its bottom 8%.

## Layering

Rain, snow, sparks and smoke are drawn on canvases inside the [interaction layer](camera-mode.md#how-the-view-is-layered), at the scene box's size, sorted among the players and the scene's items.

- **2D:** one canvas behind the players and one in front of them, which a particle is placed on at random, about 30% in front.
- **2.5D:** the floor is cut into 5 depth bands of 20 floor units, and each band's particles are drawn just in front
  of the players inside it. A player at depth 50 is in front of the far bands' rain and behind the near bands'. A
  back canvas holds weather beyond the rear, behind the walls, and a front canvas weather in front of the floor.
  Smoke in a player's own band is drawn over their feet: that hides the ankles, as intended.
- **Scene-wide weather**, a layer of its own between `scene-interaction` and `scene-overlay`, draws `dark`, lightning and `fog` over the backdrop, the floor, every item and the players. Dark is a black layer's opacity rather than a CSS filter, as a filter would break the depth bands. It never hides the overlay: an `overlayTemplate`'s text, dialogs and scrolls stay clear of dark and fog, while an `interactionTemplate`'s content is dimmed with the rest of the scene.

## Declaring weather in a scene

Any scene (an overview, a stage, a challenge) may have a `weather` array of `GameWeatherData`. Here is the
[courtyard](tutorials/sample-elements.md#putting-it-together) in a snowfall:

```json
"weather": [
  { "type": "snow", "intensity": 0.5 },
  { "type": "dark", "intensity": 0.4, "fadeMs": 4000 }
]
```

| Key         | Meaning                                                                                                                |
| ----------- | ---------------------------------------------------------------------------------------------------------------------- |
| `type`      | One of the types above.                                                                                                |
| `intensity` | 0 to 1. In a scene's declaration it must be a number: an expression would need `game.weather`, which is what it feeds. |
| `extent`    | As above. Optional.                                                                                                    |
| `fadeMs`    | Milliseconds to ease to this intensity (default 2000), so weather never cuts on and off.                               |

Declared weather merges from the overview, to the stage, to the challenge. **For each type, the narrowest scene wins**: a
challenge's `rain` replaces its stage's. Weather declared at 0 is off.

## Actions

Rule actions change the weather for **this showing of the scene**: they last until the scene is left, and a scene shown
again starts from what it declares. They apply after the declared weather, so they win.

| Action         | Takes                                      | Does                                                                     |
| -------------- | ------------------------------------------ | ------------------------------------------------------------------------ |
| `startWeather` | A weather, as above                        | Starts it, or changes the intensity and extent of that type if it is on. |
| `stopWeather`  | A type, or `{ "type": ..., "fadeMs": ...}` | Stops that type, fading out over `fadeMs` (default 2000).                |
| `clearWeather` | `true`, or `{ "fadeMs": ... }`             | Stops all weather, including what the scene declares.                    |

In `startWeather`, `intensity` may be an [expression](game-data.md#expressions), as effect times can:

```json
{ "on": { "when": "state.level > 0" }, "do": [{ "startWeather": { "type": "rain", "intensity": "state.level / 10" } }] }
{ "on": { "after": 20000 }, "do": [{ "stopWeather": { "type": "rain", "fadeMs": 5000 } }] }
{ "on": { "start": true }, "do": [{ "clearWeather": true }, { "startWeather": { "type": "fog", "intensity": 0.5 } }] }
```

The result is clamped to 0 to 1. The game's data is checked when it loads: an unknown type, a number outside 0 to 1, a bad
extent keyword, or `stopWeather` naming an unknown type is reported with where it is.

A `set` value is an expression, so a string label needs inner quotes: `{ "set": { "label": "\"Storm\"" } }`.

## Reading the weather

`game.weather.<type>` is a number: 0 when the type is off, otherwise its intensity. It is truthy when on, so rules and
templates can use it:

```json
{ "on": { "when": "game.weather.rain" }, "do": [{ "set": { "umbrella": "true" } }] }
{ "on": { "when": "game.weather.snow > 0.8" }, "do": [{ "raise": "blizzard" }] }
```

```handlebars
{{#if game.weather.dark}}It is getting dark ({{game.weather.dark}}){{/if}}
```

It is session-only, like `game.qr`, so it is never saved with progress, and a type fading out is already 0.

## Safe mode and the photosensitivity flag

**Safe mode** is on when the operating system asks for reduced motion, **or** the player turns on **Reduce flashing
(photosensitivity)**. The flag is in `localStorage` (`footsteps:photosensitive`). Players set it in the **Accessibility**
panel on a game's landing page, or in the HUD's **Menu**, where it takes effect at once, in play. In safe mode:

- lightning is at least 4 s apart, with a 600 ms ramp, 900 ms fade and a gentle peak (0.2 instead of 0.55);
- `dark` is scaled by 0.6, to make up for fewer flashes;
- particle pools are halved, and sparks twinkle more slowly;
- other effects that can flash are capped to 3 changes a second: `highlight` steps are stretched, `static` scene transitions become fades, a fade through a colour takes at least 700 ms, and `player-static` shows still.

## Trying weather out

- **Scene renderer:** `/scene-renderer` (the [Scene designer](dev-overview.md#scene-renderer)) has a **Weather** fieldset, with a
  checkbox and an intensity slider for each type, and left, right, rear and front extents (a keyword, or a number).
  One extent is shared by every type picked. The JSON for the picks is shown under it, ready to paste into a scene's
  `weather`. Each pick restarts the preview, which fades the weather in again.
- **Rules demo:** Weather stage (`public/games/rules-demo/weather/`) steps through clear, dark, rain, snow, a blizzard, fog
  of war, smoke, a storm and sparks every 30 s, with an indicator that reads `{{state.label}}` and `game.weather`.

## Where the code lives

| Path                                             | What it holds                            |
| ------------------------------------------------ | ---------------------------------------- |
| `src/entities/data/scenes/GameWeatherData.ts`    | The data shapes and actions              |
| `src/components/core/logic/WeatherSettings.ts`   | Resolving declared weather and overrides |
| `src/components/core/weather/WeatherProfiles.ts` | The intensity tables                     |
| `src/components/core/weather/WeatherLayer.tsx`   | The canvases and the animation loop      |
| `src/components/core/weather/WeatherOverlay.tsx` | Dark, lightning and fog                  |
| `src/components/core/Photosensitivity.ts`        | The flag and safe mode                   |
