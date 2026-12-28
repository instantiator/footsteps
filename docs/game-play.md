# Playing a game

A game has a landing page, a play page, and a JSON debug page. The landing page checks permissions
and offers New game or Continue; the play page runs the game, saves progress, and keeps the screen
awake while the game is incomplete, with a warning on every page when the battery is low.

## Routes

| Route                 | What it shows                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| `/`                   | The [home page](#home-page): the local repository's games, setup and design, and attributions        |
| `/game/:id`           | The game's landing page                                                                              |
| `/game/:id/play`      | The game itself                                                                                      |
| `/game/:id/calibrate` | [Floor calibration](camera-mode.md#calibrating-the-floor) for the chosen camera                      |
| `/game/:id/json`      | The game's resolved JSON, for debugging                                                              |
| `/scene-renderer`     | A scene's HTML rendered in 2.5D, for game authors ([scene renderer](dev-overview.md#scene-renderer)) |
| `/setup`              | [Plans the space](camera-mode.md#planning-the-space): floor size and where to put the camera         |
| `/replay`             | Replays a [debug recording](camera-mode.md#recording), with what the game saw in each frame          |
| `/dependencies`       | The app's dependencies and their licences, from `src/assets/license-report.json`                     |

The game routes are prerendered for every game in `public/game-repository.json`. A direct visit
to `/game/:id/play` checks the game's required permissions first, and for a game with 2.5D scenes played by camera,
that the floor is calibrated. It sends the player back to the landing page if either is missing.

An address with nothing at it, or a page that throws while rendering (for example game data that fails), shows a
friendly error page (`ErrorBoundary` in `src/root.tsx`, `ErrorPage.tsx`): what happened in plain words, a link back to
the games, and, folded away, the details to report it with (the address, game, time, browser, and the error's message,
stack and cause, or the response's status), with a Copy details button.

## Home page

The home page fits the window. Under the 👣 Footsteps title are four tabs, and only the chosen tab's panel scrolls
when its content is long:

- **Games:** a tile for each promoted game in the local repository (`promoted: true`), then why any referenced game
  couldn't be loaded. A tile glows under the pointer or the keyboard's focus.
- **Archive:** a tile for each of the local repository's other games.
- **Setup and design:** Plan your space (`/setup`), the Scene designer (`/scene-renderer`) and Replay a recording
  (`/replay`).
- **Attributions:** a link to the dependencies and their licences (`/dependencies`), then each game's credits.

The URL hash records the chosen tab (`#games`, `#archive`, `#setup-and-design`, `#attributions`), so a reload or a
shared link opens it. Changing tab replaces the hash rather than adding to the history. The arrow keys, Home and End
move between the tabs. The footer says that Footsteps is open source under the MIT license, with links to the licence
and the GitHub repository. With `?debug=true`, it also shows the site's base path.

## Landing page

The landing page fills the viewport with the game's `tileGraphic`, falling back to a plain pale blue
background when the game names no graphic, and uses the game's `gameContainerStyle.fontFamily`. Its panels use the
same translucent style as the home-page tiles, in two columns that each scroll in the space above a bar of buttons
(stacked, and scrolling together, on narrow screens):

- **On the left**, the game's title, its [indicators](#indicators) and its description.
- **On the right**, side by side, the **Permissions** panel (if the game uses the camera) and the **Accessibility**
  panel, each folding up to its heading. Permissions opens while any is still to grant, and folds up once all are
  granted; Accessibility starts folded. Below them, if the game uses the camera, the **Camera configuration** panel: the
  [camera and configuration choice](camera-mode.md#choosing-a-camera), with a live preview. The panel takes the rest
  of its column, and the preview is as large as fits in it, in the camera's shape. What's still needed
  before the game can begin shows over the preview: "Camera required" while a required camera isn't granted, and
  "Not yet calibrated" for a game with [2.5D scenes](game-data.md#scene-and-avatar-modes) until the chosen
  configuration's floor is [calibrated](camera-mode.md#calibrating-the-floor). To the right of
  the preview (under it on a narrow screen), **Reset** saves the default floor for that configuration, **Clear**
  forgets it, and **Calibrate** calibrates it.

The **Accessibility** panel has **Reduce flashing (photosensitivity)**, which softens and slows flashes such as lightning for
every game in this browser ([safe mode](weather.md#safe-mode-and-the-photosensitivity-flag)).

The bar along the bottom has:

- **Back**, on the far left, which returns to the home page's list of games.
- **Plan space**, which opens the [setup planner](camera-mode.md#planning-the-space) in a new tab.
- **Clear calibrations**, for a game with 2.5D scenes, which forgets every camera configuration's floor after
  asking.
- **Continue**, only when valid saved progress exists, which resumes it.
- **New game**, which clears this game's saved progress and starts a fresh game, after asking first if there is
  saved progress to lose.

Continue keeps the challenges already solved, and the HUD's Go to and Reset change them, so a play-test meant to
start fresh wants New game.

Both start buttons stay disabled until the initial checks have finished, until every permission the game requires
has been granted, and, with the camera granted, until the chosen configuration's floor is calibrated for a game with
2.5D scenes.

A game whose camera is optional also offers **Play without the camera** in the camera dropdown. Chosen, the game
starts at `/game/:id/play?noCamera=true` (the [`noCamera`](configuration.md) setting): the camera stays off even where
it is available, each scene plays in its [fallback mode](game-data.md#scene-and-avatar-modes), and the floor needn't
be calibrated. It's for playing, or testing, by mouse.

### Indicators

Each game's tile on the home page (below its text), and its landing page, show indicators worked out from its data and
saved progress, so authors never write them. Each has a tooltip.

| Indicator    | Shows                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| Scene modes  | `2D`, `2.5D`, or both: every scene's `scene` and the game's own, or `2D` if none says                  |
| Camera icon  | A scene needs the camera (`camera` with no `fallback`); nothing if it can be played without            |
| Music icon   | An opening or closing music resource                                                                   |
| Speaker icon | Sound effects: a stage sound resource, or a rule's `sound` action                                      |
| QR code icon | It reads [QR codes](camera-mode.md#qr-codes): a scene with `qr.enabled` or `qr.codes`, or `qrScanning` |
| Progress pie | The share of its challenges solved, only when there is a saved game                                    |

The code is `gameIndicators` in `src/components/core/logic/GameBadgeUtils.ts`, shown by `GameBadges`.

## Permissions

A game uses the camera when `modules.avatar`, or the `avatar` of any overview, stage `shared`, challenge or reset
scene, has `mode: "camera"`. It requires the camera when any of them has `mode: "camera"` with no `fallback`.
A game that doesn't use the camera shows no permissions panel.

The landing page asks the browser for each permission the game uses with
`navigator.permissions.query({ name: "camera" })`. A granted permission gets a check mark. Once
checked, anything else gets a Grant button.

Granting calls `getUserMedia({ video: true })`, stops the returned tracks immediately, and checks
again. A successful request is remembered for the tab in `sessionStorage`, and counts as granted
unless the browser later reports it as denied. So a browser that cannot report the camera permission
(the Permissions API is missing or rejects the name) needs one Grant click per tab.

The play route repeats the check for a required permission, so a bookmark or typed URL cannot skip the landing page.
It allows play only when the permission is granted (including a grant remembered for the tab), and redirects to
the landing page otherwise. A game that only enables the camera can start without a grant. The browser asks when the
first camera scene appears, and if the player refuses, the game plays on by clicks.

## Saved progress

Progress is saved in `localStorage` under `footsteps:game-state:<gameId>`. The stored value is a
versioned projection, not the runtime `GameState`:

- the format version and game id;
- the solved challenge ids for each stage;
- the current stage and overview scene.

On load, stage completion and sequential availability are rebuilt from the solved challenges. The
authored game data always comes from the current repository. The saved value is ignored when it is
corrupt, from another version or game, or refers to stages, challenges, or views the game no longer
has.

Every change after the initial state is saved. Opening a game and doing nothing does not create a
Continue entry. New game clears the key; Continue navigates to play and lets the play page load the
stored state.

The full rationale is in [ADR 0003](ADRs/0003-save-progress-in-local-storage.md).

## Keeping the screen awake

While a game is open, visible, and not complete, `useWakeLock` requests a screen wake lock with the
Screen Wake Lock API. It releases the lock when the game completes, the tab is hidden, or the game
unmounts, and reacquires it when the tab becomes visible again, or when the browser releases it
while the tab is still visible (for example on entering a battery saver mode). The API is not
available in every browser; when it is missing or refuses the request, the game logs a warning, shows a small notice
in the top-left corner that the device may sleep (which the player can dismiss), and carries on without a lock.
Keeping the device awake is then up to the player: there is no workaround such as a looping video.

If the device sleeps anyway, the camera is opened again as the page shows: `CharacterCamera` drops a stream whose
track has ended (on `visibilitychange`, or the track's own `ended`), and the vision model, which is held only while
there is a stream, loads again with the new one.

## Low battery warning

`BatteryWarning`, rendered by the root route, shows a banner on every page when the battery is at or
below 20% and not charging, so a game isn't cut short by the device shutting down. It uses the
Battery Status API, which only Chromium browsers (Chrome, Edge, Android) provide; elsewhere it shows
nothing. So that every player is told, a game's landing page also reminds them to plug the device in, and warns while
the browser is offline (`LandingNotices`).

## The HUD

The HUD has a bar in each top corner, on a semi-transparent white background. Every icon has a tooltip.

- **Top left:** **☰** opens the menu below it, and **⧉** pops the menu out to a window of its own (see below).
- **Top right:** **full screen** (corners out; corners in to come back), and **✕ Close**. Where the browser has no
  fullscreen (iPhone Safari), full screen makes the game fill the visible window instead, and its tooltip suggests
  adding the page to the Home Screen.

**Close** steps back one level, after asking (eg. "Close this challenge?"): a challenge picked in a stage of several
back to its stage, a stage (or a challenge alone in its stage) back to the overview, and the overview out to the game's
landing page.

The menu's panels, top to bottom:

| Control                                                                  | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Operator notes                                                           | The stage and challenge on screen, named as in the scene list, and the challenge's [`notes`](game-data.md#structure) for the operator, if it has any.                                                                                                                                                                                                                                                                                                                                     |
| **Pick a scene**, **Reset**, **Go to scene**                             | Lists the title screen and stages overview (if the game has them), then each stage and its challenges, showing the scene the game is in until another is picked. Go to scene opens the picked one; Reset makes a completed (✓) stage or challenge playable again. Locked (🔒) entries can be picked while **Allow locked scenes** is ticked, as it is at first: Go to scene then unlocks the stage. Untick it to see only what the players can reach. Both ask first, and close the menu. |
| **Enter keyword**, **Submit**                                            | Answers each challenge on screen with the keyword, and shows it as a QR code for a moment, so [QR rules](rules.md#qr-triggers) fire as for a code the camera reads. For a damaged code, a word the players shout, or players with no keyboard.                                                                                                                                                                                                                                            |
| **Show typing**                                                          | On at first: the keyword shows as it is typed, in dark letters with a light glow, centred near the top of the game, so players can spell a word out.                                                                                                                                                                                                                                                                                                                                      |
| **Manual trigger...**, **Fire once**, **Set on**, **Set off**, **Clear** | The shown scenes' [manual triggers](#manual-triggers), when they have any.                                                                                                                                                                                                                                                                                                                                                                                                                |
| **Complete challenge**                                                   | Only while an unsolved challenge is on screen: solves each one, as a right answer would.                                                                                                                                                                                                                                                                                                                                                                                                  |
| **Clue scrolls...**, **Show clue**, **Dismiss clue**                     | Shows again a [clue scroll](game-data.md#clue-scrolls) the scene has shown in this run, and hides the one showing.                                                                                                                                                                                                                                                                                                                                                                        |
| **Reward...**, **Players**                                               | Bursts the chosen [reward](game-data.md#reward) animation on each player (or the mouse-feet, or the middle of the game without either), as a rule's `reward` with `players: "all"` does.                                                                                                                                                                                                                                                                                                  |
| **Sound...**, **Play**                                                   | Plays one of the game's sound resources (those whose file ends in an audio extension, eg. `.mp3`), as a rule's `sound` does.                                                                                                                                                                                                                                                                                                                                                              |
| **Debug mode**                                                           | Switches the [debug aids](camera-mode.md#debugging). They start as the [`debug` setting](configuration.md) says. While it's on in a camera game, **Record** (then **Stop** and **Download**) shows just below it, to make a [debug recording](camera-mode.md#recording).                                                                                                                                                                                                                  |
| **Reduce flashing**                                                      | Switches the [photosensitivity flag](weather.md#safe-mode-and-the-photosensitivity-flag) at once, in play. It is saved in this browser, and the landing page's **Accessibility** panel sets it too.                                                                                                                                                                                                                                                                                       |
| **Skip resets**                                                          | Skips every [reset scene](game-data.md#reset-scenes), as if each were finished at once, for play-testing. It starts as the [`skipResets` setting](configuration.md) says.                                                                                                                                                                                                                                                                                                                 |
| **Selected camera**, **Select**, **Recalibrate**                         | In a game that uses the camera. The list marks the camera the game is using "(active)", and offers **No camera** in a game that can be played without one, as the landing page does. Select saves the camera picked (or No camera) and reloads the game, which keeps its progress and uses that camera's calibration. Recalibrate opens the calibration page, whose Save and close (or Close) comes back to the game.                                                                     |
| **Player scale**, **Motion gain**                                        | Draws players smaller or larger, and moves them further than they walk, from the next frame, to try scales during a play-test. They start as the query, the calibration page, or the defaults say, and take values in the calibration page's ranges. Not saved.                                                                                                                                                                                                                           |
| **Reset settings**                                                       | With **Guide** (in a game with a [guide](game-data.md#game-guides)) and the ways out, below: returns the debug aids, skip resets, player scale and motion gain to what the game started with, after asking.                                                                                                                                                                                                                                                                               |
| **Return to games catalog**, **Return to landing page**                  | Leave the game, after asking.                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

Stages and challenges are listed by number, with their [`label`](game-data.md#structure) if they have one:
`Stage 2: Ring collection`, and under it `Challenge 2.1`. Going to a challenge opens its stage showing that challenge
(with any shown alongside it, if the stage shows several at once), even if earlier ones are unsolved. Once those are
solved, or the stage closes, the stage goes back to showing its challenges in order. Resetting a challenge is the same
as a rule's `resetChallenge`: it is unsolved again, its stage's completion follows, and its scenes and reset scenes
start afresh. A stage it unlocked stays unlocked.

### Manual triggers

**Manual trigger...** lists the shown scenes' [manual triggers](rules.md#manual-triggers): those with an `order`
first, then a break, then the rest. **Fire once** starts the picked one's rules. A trigger that overrides a presence
condition (eg. "A player is near the door") also gets **Set on**, **Set off** and **Clear**; each is disabled when it
would change nothing.

Override triggers show three symbols, read as a sum, under a **Detected + Override = Acting** heading:

| Column   | Means                                   | On  | Off | None |
| -------- | --------------------------------------- | --- | --- | ---- |
| Detected | What the camera sees now (muted)        | 🔘  | ⚫  |      |
| Override | What the menu forces                    | ✅  | ❌  | ➖   |
| Acting   | What rules act on: the override, if any | 🟢  | 🔴  |      |

So `🔘 + ❌ = 🔴 A player is near the door (forced off)` means a player is there, but rules act as if not. The name
ends with what it is doing: `(on)`, `(off)`, `(forced on)` or `(forced off)`. Once picked, a line under the buttons
spells the three out, eg. `Detected: on + Override: off = Acting: off`. Triggers with no overrides show "Manual
trigger" in place of the symbols. The list refreshes four times a second. The demo game (`rules-demo`) has some to try in its pits, walk
around, effects, lava bridge and spaceship scenes.

### The pop-out menu

**⧉** opens the menu in a window of its own, so a games master can run the game from a second screen. The browser
may ask to allow pop-ups first; if it blocks the window, the menu stays where it was. Once the window has opened, ☰
and ⧉ hide in the game; they come back when the window is closed. The window closes with the game, so a camera switch
(which reloads the game) closes it too. Questions the menu asks show in the window it was used from.

## Where the code lives

| Path                                               | What it does                                                                                |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `src/pages/LocalGameLanding.tsx`                   | Loads the local repository and game for the landing route                                   |
| `src/components/landing/GameLanding.tsx`           | Landing layout, and the Continue, New game, Guide and Setup controls                        |
| `src/components/landing/GameBadges.tsx`            | A game's indicators, on its tile and landing page                                           |
| `src/components/core/logic/GameBadgeUtils.ts`      | Works out the indicators from the game's data and saved progress                            |
| `src/components/landing/GamePermissionPanel.tsx`   | Permission list, states, and Grant buttons                                                  |
| `src/components/landing/CameraPicker.tsx`          | Camera and configuration dropdowns, mirror checkbox, live preview, and floor buttons        |
| `src/components/landing/ButtonBar.tsx`             | The bar of buttons along the bottom of the landing and calibration pages                    |
| `src/components/landing/PlanSpaceLink.tsx`         | **Plan space**: the setup planner for the camera in use, in a new tab                       |
| `src/components/landing/PictureWarnings.tsx`       | What's still needed, over a camera picture                                                  |
| `src/components/landing/ClearAllCalibrations.tsx`  | **Clear calibrations**, after asking                                                        |
| `src/components/landing/GamePageStyle.ts`          | A game's background and font, for its landing and calibration pages                         |
| `src/components/landing/useGamePermissions.ts`     | Checks, grants, and gates the landing controls                                              |
| `src/components/core/logic/GamePermissionUtils.ts` | Camera requirement scan, permission query, and request                                      |
| `src/components/core/GamePermissionGuard.tsx`      | Direct-play permission guard and landing redirect                                           |
| `src/entities/state/GameStateStorage.ts`           | Versioned local-storage projection, validation, and clearing                                |
| `src/providers/GameStateProvider.tsx`              | Loads saved progress and saves each change                                                  |
| `src/components/core/WakeLockHook.ts`              | Screen wake lock lifecycle                                                                  |
| `src/components/core/ErrorPage.tsx`                | The friendly error page, and `ErrorDetails.ts` the details it shows                         |
| `src/components/core/WakeLockNotice.tsx`           | The dismissible notice where the screen can't be kept awake                                 |
| `src/components/landing/LandingNotices.tsx`        | The landing page's plug-in reminder and offline warning                                     |
| `src/components/core/HeadsUpDisplay.tsx`           | The HUD's bars, Close, and the menu inline or popped out                                    |
| `src/components/core/OperatorMenu.tsx`             | The menu's panels                                                                           |
| `src/components/core/HudClues.tsx`                 | The clue scrolls panel                                                                      |
| `src/components/core/HudNotes.tsx`                 | The operator notes panel                                                                    |
| `src/components/core/logic/Clues.ts`               | Clue scrolls: showing, dismissing, and those a scene has shown                              |
| `src/components/core/sfx/ClueScroll.tsx`           | The clue scroll on screen                                                                   |
| `src/components/core/HudPopout.ts`                 | The pop-out window                                                                          |
| `src/components/core/logic/HudNavigation.ts`       | The scene list, Go to scene, Reset, Close's steps, keywords, and the progress for the guide |
| `src/components/core/BatteryWarning.tsx`           | Low-battery banner on every page                                                            |
| `src/components/guide/GameGuide.tsx`               | The game guide page, following the game's progress                                          |
| `src/components/guide/GameProgress.ts`             | Listens to the progress relay, and picks the stage and challenge to open                    |
| `src/components/guide/ProgressSender.tsx`          | Sends the game's progress to the relay                                                      |
| `src/components/guide/GuideButton.tsx`             | The Guide button, and its dialog with the guide's QR code                                   |
| `src/components/guide/SetupGuide.tsx`              | The setup guide page                                                                        |
