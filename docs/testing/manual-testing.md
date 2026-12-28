# Manual testing: camera mode

A short script for checking camera mode with a real webcam. The automated suites cover the logic;
this covers what only a person in front of a camera can confirm.

## Before you start

- `npm install` and `npm run dev`.
- A webcam, and permission for the browser to use it.
- Camera mode enabled for `magic-trifle` in `public/game-repository.json`:

```json
"modules": {
  "avatar": { "mode": "camera", "preview": true }
}
```

Revert the module change when you have finished. The committed game sets `modules.avatar` to the mouse, but
one of its scenes turns the camera on, so the landing page still offers the camera, without requiring it.

## Camera smoke test

Open <http://localhost:5173/game/magic-trifle>.

- [ ] The landing page fills the viewport with the game's tile graphic and shows its title and
      description.
- [ ] The permissions panel lists Camera, with a Grant button, and New game is disabled.
- [ ] Click Grant and allow the camera. The panel shows a check mark, and New game becomes enabled.
- [ ] A dropdown lists your cameras, with a mark on "System default", and a live preview shows.
- [ ] Choose another camera (if you have one): the preview switches, and the mark moves. Reload: it is still chosen.
- [ ] Unplug the chosen camera: the dropdown goes back to the system default.
- [ ] Tick "Mirror picture": the preview flips.
- [ ] Click New game. The URL changes to `/game/magic-trifle/play`.
- [ ] A small preview appears in the top right, flipped if you ticked "Mirror picture".
- [ ] The player's silhouette replaces the room around them, as a black cut-out.
- [ ] Walking around moves the silhouette with you.
- [ ] The page shows no errors in the browser console.

Now add `?debug=true` to the URL and reload ([Configuration](../configuration.md) lists every setting).

- [ ] Each player is tinted their own colour, and their head, hands and feet are marked with dots.
- [ ] A readout over the silhouette shows the frame rate, inference time, and the people, hands and
      feet found. With one player standing full length in a lit room, it shows 1 person, 2 hands and
      2 feet, at 10 fps or more.
- [ ] The console still shows no errors.

## Home page

- [ ] `/` fits a laptop screen without scrolling: the 👣 title, the three tabs and the footer all show, and only the
      panel scrolls when there are more games than fit.
- [ ] Clicking a tab, or the arrow keys on the tabs, switches the panel and the URL hash; reloading opens the same
      tab; Back doesn't step through tab changes.
- [ ] A game tile glows under the pointer, and when it has the keyboard's focus.
- [ ] The footer's links open the MIT licence and the GitHub repository; `?debug=true` adds the base path.
- [ ] At phone width the tabs scroll sideways in one row, and the tiles fit the panel.

## Landing, progress, and keep-awake

Turn camera mode off everywhere for this section: set `modules.avatar` and every scene's `avatar` to
`{ "mode": "mouse" }`. The committed game has one scene that turns the camera
on, so changing only the module is not enough.

- [ ] `/game/magic-trifle` shows no permissions panel, and New game is enabled.
- [ ] Complete a challenge, return to `/game/magic-trifle`, and Continue appears.
- [ ] Continue opens `/game/magic-trifle/play` at the saved stage.
- [ ] New game clears the saved progress: after it, Continue is gone on the next landing visit.
- [ ] Set a scene's `avatar` to `{ "mode": "camera" }`, clear the site's camera permission, and visit
      `/game/magic-trifle/play` directly: it returns to the landing page, and New game is disabled until you grant
      the camera. With `"fallback": "mouse"` added, it plays, and asks for the camera when the first camera scene
      appears.
- [ ] On `/`, each tile shows its indicators below its text: scene modes, then icons (with tooltips) for a required
      camera, music, sound effects and QR codes, and a progress pie once a game is saved. Demo scenes shows "2D",
      "2.5D", the speaker and the QR code, and no camera (it can be played by mouse).
- [ ] A camera-optional game's camera dropdown offers "Play without the camera". Chosen, New game starts without the
      camera, and without asking to calibrate a 2.5D game's floor.
- [ ] With saved progress, New game asks before clearing it; cancelling keeps it. Without saved progress, it doesn't
      ask.
- [ ] **Back**, at the far left of the bar, returns to the home page.
- [ ] **Plan space** opens `/setup` in a new tab.
- [ ] **Layout:** at desktop size, the title is on the left, the permissions and camera configuration on the right,
      and the buttons in a bar along the bottom, with nothing hidden behind the bar. At phone width the panels stack
      and scroll above the bar.
- [ ] Demo scenes' 2D stages play through by mouse: light the three lamps, answer the riddle ("keyboard"), and pick the
      green door.
- [ ] Demo scenes' jump and duck stages, with the camera: after the countdown, snowballs roll in low and bats swoop in high, faster as
      the score rises. Jumping a snowball and ducking a bat costs nothing; being hit costs a life; three lost restart
      the run; reaching the target completes it and opens the long run. Note how reliably jumps clear the snowballs
      and ducks clear the bats, to tune its thresholds.
- [ ] While a game is open and incomplete, the device does not sleep or dim the screen. Completing
      the last stage releases the wake lock; check the browser console for wake-lock warnings if the
      device still sleeps.
- [ ] In Chrome, override the battery to 15% and discharging (DevTools → Sensors, or a stubbed
      `navigator.getBattery`): the low-battery banner shows on `/`, `/game/magic-trifle` and the
      play page, and goes when charging.
- [ ] In a browser without the Screen Wake Lock API (or with it refused), the play page shows "This device may go to
      sleep" in the top-left corner, and × dismisses it.
- [ ] With the camera on, let the device sleep mid-game and wake it: the silhouette comes back within a few seconds,
      without reloading.
- [ ] Every game's landing page reminds the player to plug in. With the network off (DevTools → Network → Offline),
      it also warns that it's offline, and the warning goes when back online.
- [ ] On an iPhone, Full screen makes the game fill Safari's visible window, and Exit full screen puts it back. Added
      to the Home Screen and opened from there, the game shows without Safari's bars.
- [ ] On a phone, the home page shows one or two game tiles per row; on a desktop monitor, no more than six.

## Bug #16: the segmentation loop keeps running

Bug #16 was a segmentation loop that kept using a disposed model after its component changed. The
loop must survive a debug toggle, a resize, and closing a challenge.

Start with `?debug=true`. To change the flag without reloading the page, paste this into the browser
console (it changes the URL and tells React Router to re-read it):

```js
history.pushState({}, "", "?debug=false");
dispatchEvent(new PopStateEvent("popstate"));
```

- [ ] Toggling debug on and off (repeat the snippet, changing the URL) leaves the silhouette
      tracking.
- [ ] Resizing the window keeps the silhouette tracking, and the layers still line up.
- [ ] Opening a challenge and returning to the overview keeps the silhouette tracking, and no
      "disposed" or vision-model errors appear.

## Per-scene on, off, and preview

The avatar mode is resolved scene by scene: the strongest mode an active challenge sets wins (`camera`, then
`mouse-feet`, then `mouse`); otherwise the stage's shared scene, then the overview scene, then the game's
`modules.avatar` setting applies.

| Check                                               | How                                                                                                                  | Expected                                              |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| The title screen uses the game default              | Load the game                                                                                                        | Camera as configured in `modules.avatar`              |
| A stage can turn the camera off                     | Add `"avatar": { "mode": "mouse" }` to `stages[].scenes[0]` for `stage-1`                                            | Entering stage 1 removes the preview and silhouette   |
| Returning reacquires the camera                     | Close the challenge from the stage above                                                                             | Preview and silhouette return, with a fresh stream    |
| The preview can hide while the camera keeps working | Set `"preview": false` on the same scene                                                                             | The preview container is hidden, the silhouette moves |
| A challenge can override its stage                  | Add `"avatar": { "mode": "camera", "fallback": "mouse" }` to one challenge scene, and `"mouse"` to the stage's scene | Entering that challenge turns the camera on           |
| A challenge that says nothing inherits its stage    | Remove the challenge's `avatar` setting and set the stage's scene to `camera`                                        | Entering the challenge keeps the camera on            |

The preview is hidden with CSS rather than unmounted: the `<video>` is the segmentation source, so
the silhouette must keep working when the preview is off.

## Each camera interaction

Interactions are declared by scene rules (see [rules and state](../game-data.md#rules-and-state)). For example,
to make stage 1 respond to a hand at half coverage, change the stage link's rule on the overview scene:

```json
{
  "on": { "interact": ["hand-enter"], "target": "#stages-link-stage-1", "threshold": 0.5 },
  "do": [{ "enterStage": "stage-1" }]
}
```

The threshold is the fraction of the body part that must be inside the element (0–1, default 1).
An interaction fires once when it starts, and re-arms when the body part leaves the element.

| Interaction  | How to perform it                                            | Expected                                           |
| ------------ | ------------------------------------------------------------ | -------------------------------------------------- |
| `click`      | Click the element, or focus it and press Enter or Space      | Enters the stage, as before                        |
| `hand-enter` | Put a hand over the element                                  | Enters the stage once, when the threshold is met   |
| `foot-enter` | Put a foot over the element                                  | Enters the stage once, when the threshold is met   |
| `head-enter` | Put your head over the element                               | Enters the stage once, when the threshold is met   |
| `body-enter` | Cover the element with any part of your body                 | Enters the stage once, when the threshold is met   |
| `any-enter`  | Cover the element with any single body part                  | Enters the stage once, when the threshold is met   |
| `jump`       | Stand inside the element, jump up, and land or settle inside | Enters the stage once, when the sequence completes |

A jump must happen within 1.5 seconds: rise, fall, then come to rest with the feet still inside the
element. Moving outside during the sequence is allowed, but the feet must return to complete it.

Try each interaction at least twice: once with the default threshold, and once with a low threshold
such as `0.2`. Confirm that holding still fires only once, and that moving away and back fires again.

- [ ] Complete a stage while standing with a hand over the next stage's link. When the overview
      fades back in, the stage does not open until you move the hand away and back.

## From behind

The way the game is meant to be played, and not yet tested. Put the camera behind you, a little above and looking
down, so it can see your head and your feet everywhere you'll stand, with the screen in front. Choose that camera on
the landing page, with "Mirror picture" off. Record the results in
[ADR 0010](../ADRs/0010-player-tracking-from-behind.md), as its choices depend on them.

Play the rules demo with `?debug=true`:

- [ ] **Direction:** step right. You move right on screen.
- [ ] **Depth:** open "Walk around". Walk from the back of the floor to the front, past each post. You pass behind a
      post while you stand further back than its foot, and in front of it once you are nearer.
- [ ] **Jumps:** jump beside a post. You stay on the same side of it.
- [ ] **Standing on a line:** stand with your feet level with a post's foot. You don't flicker in front of and behind it.
      If you do, raise `cameraDepthDeadband`. If walking away feels slow to show, lower `cameraDepthWindowMs`.
- [ ] **Two players:** one stands behind a post, the other in front.
- [ ] **What the models find:** note how many hands and feet the readout finds, and how often. Repeat with
      `&visionModel=mediapipe` and `&visionModel=movenet`.
- [ ] **Interactions:** check `hand-enter`, `foot-enter`, `head-enter` and jumps on the stages overview and the pits.
      Head and foot points may fail from behind, as the models look for faces and feet.
- [ ] **Gap filling:** add `&cameraFillGaps=true` and move around. No copy of your outline appears away from you.

## The rules demo

`rules-demo` exercises scene rules and state, reset scenes, sounds and rewards, and turns the camera on for its stages overview and all its stages, each falling back to the mouse.
Play it once with the camera (`?debug=true` shows where your hands and feet are found), and once with "Play without the camera" ticked on its landing page: the pits, bridge across lava, and walk around then play by mouse-feet.

- [ ] **Candles:** two candles stand on the bottom edge of the stages overview. Hold a hand (or the mouse) over the top
      of one: its flame and glow show, flickering gently (still, with reduced motion), and the other stays unlit.
- [ ] **State is kept:** light a candle, open a stage, close it again: the candle is still lit, and still is after a
      reload.
- [ ] **Grid reset:** open the balloons: a dark grid shows, with a lit "Start" cell at the front left and "Stand on
      Start, or put your mouse on it" at the top. Stand on Start (or hover it): a chime and sparkles, "Get ready!" and
      a big 3, 2, 1 with a tick each second, then the balloons start. A pointer elsewhere leaves the grid showing. It
      comes back each time the stage opens, and the pits, walk around and both jump and duck stages use it too.
- [ ] **Balloons:** balloons fall one at a time, swaying. Click one, then pop one with a hand: it bursts where it
      is with a pop sound, the score goes up, and a new one appears at the top, in a different place and the next colour (red, green, yellow, blue, magenta, cyan, then red again). A balloon that reaches the bottom bursts there with
      no score. At 10 the stage completes.
- [ ] **Balloons start afresh:** close the balloons stage partway and open it again: the score is back to 0.
- [ ] **Start already in place:** leave the mouse (or stand) where a reset scene's start appears, and trigger the
      reset: the start is taken at once, without moving.
- [ ] **Avoid the pits:** opening it shows the grid reset. Step on Start: a chime and sparkles, "Get ready!", and
      about 3 s later the floor fades in: three deep pits, each with a skull sign leaning a different way beside it, and a
      clear path up between them to the door. The signs don't catch your hand or mouse. Step into a pit: you fall out of view, and about 1.5 s later you are
      asked back to Start. Step on the door's base: fireworks and a fanfare, and the stage completes. Reload
      partway: you are asked for the start again. By mouse-feet, the same works by moving the mouse, without the fall.
- [ ] **Bridge across lava:** you are asked to stand on Start, in the front left cell, and the bridge appears under
      you, curving from there to a black door. Section 4 is not there at first: when you reach section 3 it flickers in
      through TV static over 2 s, and only then can you stand on it (before that it is lava). Step onto each next
      section: the one behind quakes for a second, then
      falls, and stepping back where it was is stepping on lava. Put a foot on the lava: the whole screen, edge to edge
      and in front of you, tints red and glows at its edges, pulsing, and you fizzle into static with a red glow. Step back on the bridge within 2 s: the warning goes. Stay on the
      lava for 2 s: you fall out of view, and about 0.5 s later you are asked back to Start. Stand on the door (or click
      it) from the last section for a second: fireworks and a fanfare, and the stage completes. The door does nothing
      from an earlier section. By mouse-feet, move the mouse along the bridge.
- [ ] **Party games overview:** opening the game shows the grid reset; after Start, a pink room with Memphis shapes
      and a terrazzo floor outlined in black, with a yellow "Ring collection" tile and a teal "Sliding things hero"
      tile at the back. Stand on a tile (or rest the mouse on it) for a second: its stage opens. Coming back shows
      Start again first, and a completed stage's tile is paler with a tick.
- [ ] **Ring collection** (Party games): opening it shows the grid reset; after Start, a gold ring hovers over a purple tiled
      floor, bobbing, with a dark shadow beneath it and a glint now and then, "Collected 0 rings" on a scroll at the
      top, and a faded 30 counting down at the bottom right. Stand near the ring's shadow, or touch the ring with a
      hand (or move the mouse onto the shadow): a chime and sparkles, the ring spins off and fades, the count goes up,
      and a new ring is already somewhere else, never near Start. At 0 the ring goes and the score shows large in the
      middle for 10 s, then the stage completes.
- [ ] **Sliding things hero** (Party games): opening it shows the grid reset; after Start, four rails run over the ring
      collection's floor back to the horizon, fading as they go, and pale symbols (a moon, a heart, a sun) drift
      across the sky. Shapes of every kind and colour come down the rails from far away, at chest height with a
      shadow on the floor beneath, coming faster and closer together as time goes on. "Hit 0 shapes" shows on a scroll
      at the top and a pale box counts down from 60 at the bottom right. Touch a shape with any part of you (or move
      the mouse onto its shadow): sparks burst, a pop plays, the shape goes and the count goes up. A shape a stride
      in front of or behind you doesn't count. Shapes vanish once past the front of the floor. At 0 the shapes go and the score shows large for 10 s, then the stage
      completes.
- [ ] **Walk around:** see [The floor and 2.5D scenes](#the-floor-and-25d-scenes) first, then
      [From behind](#from-behind). Its scroll opens first: page on, type "walk", and you are asked to stand on the start, in the front left
      corner. Step on it and the posts appear. Step on the spring in the middle: you spin away, and about 1.5 s later
      you are back at the start. "Done" completes the stage.
- [ ] **Effects:** see [Player effects](#player-effects). After standing on Start, six items float across the upper scene
      and six tiles lie on a bordered floor. Clicking an item, or waving a hand into it from anywhere on the floor,
      fires its effect; walking onto a tile (or putting the mouse on it) fires that tile's effect and shows what it did.
      There is room to walk around and between the tiles. "Done" completes the stage.
- [ ] **QR codes:** print `public/games/rules-demo/qr/codes.svg`. In the QR codes stage, hold up "hello": a gold
      outline follows it, the card with "hello" sits upright on it, and the readout lists it. Cover the lamp with a code
      and keep still for a second: it lights with a chime. Bring a code near the door: it opens with a pop. Show
      "sesame": the stage completes. Take the code away from the door: it closes after a second. By mouse
      (`?noCamera=true`), press Q and type "hello" and then "sesame": the card sits on the typed code, and the stage
      completes. On the landing page, **QR codes** saves `rules-demo.printables.zip`, with a QR and an Aztec
      PNG for each of hello, lamp, door and sesame. See [QR codes](../camera-mode.md#qr-codes).
- [ ] **Manual triggers:** open the HUD menu in Avoid the pits, Walk around, Effects, Bridge across lava and the
      Spaceship video. **Manual trigger...** lists that scene's triggers. Set on "Player on pit": you are asked back to
      Start, as if you had stepped in, and the row reads `⚫ + ✅ = 🟢 … (forced on)`. Set off "Player off the bridge" and stand on the
      lava: nothing happens. In Effects, Fire once on an item's trigger starts its effect, and on a tile's shows its message (player effects need a player). In the Spaceship, Start, Pause and
      Restart drive the view screen; "Player at chair" completes the stage only once the video has played.
- [ ] **Reduced motion:** with the system's reduce-motion setting on, the sounds still play but there are no
      sparkles or fireworks.
- [ ] **Covering:** with the HUD over part of the game, a hand under the HUD's buttons does not count.

## The floor and 2.5D scenes

Use the demo (`rules-demo`, "Demo scenes"), a 2.5D game, with the camera granted on its landing page. Start with no saved
floor: on the landing page, **Clear calibrations**.

- [ ] The landing page draws no floor on the preview, shows "Not yet calibrated" over it, and New game is disabled.
- [ ] **Default corners:** with the camera set up as the defaults assume (about 2 m high, tilted down a little), the
      outline lines up roughly with a floor about 2.6 m wide and 2 m deep, starting 2.5 m from the camera.
- [ ] **Calibrate:** press **Calibrate** to the right of the preview, and drag each corner to a corner of the real floor, then try the
      arrow keys on a corner. A drag that would fold the shape stops. The outline lines up with the real floor.
- [ ] **Walking the edges:** walk to every edge and corner of the calibrated floor. Your feet stay tracked and
      green, red just past an edge, and your whole body stays in view at the back.
- [ ] **A second person:** someone else stepping into view shows "Only one person should be in view", the feet
      stop turning green or red, and Save and close is disabled, until they step out again.
- [ ] **The page fits:** on a laptop screen, the title and steps sit on the left and the picture on the right, with
      the bar along the bottom and nothing scrolling. The heading names the camera and configuration, with an asterisk
      while unsaved.
- [ ] **Close** with a moved corner asks first; cancel stays. **Plan space** opens `/setup` for this camera in a new
      tab.
- [ ] Save and close: the landing page outlines the saved floor on the preview, "Not yet calibrated" has gone,
      and New game is enabled.
- [ ] **Configurations:** with a camera that offers more than one (the LifeCam HD-3000 offers HD and SD), switch
      configuration on the landing page. The other configuration shows "Not yet calibrated"; calibrate it too, and
      switching back and forth keeps each floor. Play in each: your feet land on the floor calibrated for it.
- [ ] **Clear** to the right of the preview forgets the chosen configuration's floor only: "Not yet calibrated" returns for it,
      and the other configuration keeps its floor.
- [ ] **Reset** saves the default floor: the default outline appears on the preview, and New game is enabled.
- [ ] **Plan space** opens `/setup` on the camera in use: with the LifeCam on SD, "Known webcam" starts on its SD
      configuration. Opened from the home page instead, it starts on the browser's default camera if it's known, and
      on "Generic webcam" if not.
- [ ] **The fitted view:** open "Walk around". The view has the crop's shape: your feet reach the bottom edge at the
      floor's front, and your head stays in view at the back.
- [ ] **A small calibration:** calibrate a small floor, about a metre square, and play "Walk around" again. The view
      is narrower, with wide side bars, and nothing important is cut off: the posts, "Done" and your head at the back.
- [ ] With `?debug=true`, "Walk around" outlines the floor over the scene, shades what is off it, and your feet are
      green on it.

### Floor-placed items, on a real camera

Run these on both 2.5D games: the demo's "Walk around", and Nanny's Magic Trifle's stepping stones (its overview
turns the camera on).

- [ ] **Under your feet:** stand where a floor item stands (the near post's foot, the far post's, a stepping stone),
      at the front and at the back of the floor. The item appears under your feet.
- [ ] **Sorting:** walk past the posts. You go behind each one, then in front, without flickering where you cross.
- [ ] **Thickness:** the near post lights only while you stand beside it, not from further forward or back, even with
      a hand or foot over it. Jump beside it: it stays lit, as a jump doesn't change your floor position.
- [ ] **Following:** walk around. The ring under you and the position at the bottom follow you without noticeable
      lag or jitter, and stand still when you do.
- [ ] **Trifle by mouse:** with the camera off, the stepping stones stand in a row on the floor, scaled for its depth,
      and still float, glow and take clicks. Each stage's scroll opens, takes an answer and closes.

### Floor surfaces, on a real camera

Run these on Nanny's Magic Trifle's stepping stones (the river, bank, forest and sky) and the demo's "Walk around"
(the tiles, walls, hills and horizon).

- [ ] **Lining up:** the floor surfaces, walls and backgrounds line up with the calibrated floor. Recalibrate (drag a
      back corner down, then the other one), and they follow the new floor, the horizon slanting with it.
- [ ] **Standing on a floor area:** stand on the lit tile in "Walk around": it lights. Stand just off its corner,
      inside the box it would have on screen but not on the tile itself: it doesn't.
- [ ] **Any screen shape:** play on a wide screen, then a narrow window (or a portrait screen). The scene stays at the
      floor's shape, standing on the bottom edge, with the river, bank, forest and sky (or the demo's grass and sky)
      filling the rest of the screen, and no blank space. Your silhouette still lines up with the floor, and stays
      visible when you step off the floor's sides.

### Spectators, on a real camera

Run these on the demo's "Walk around" and "Cross the floor", which show spectators faded and grey.

- [ ] **Stepping off:** walk off the floor's side and wait. After about a second you fade and turn grey, more the
      further you go, and stepping on a target off the floor fires nothing.
- [ ] **The edges:** stand just inside each edge, and jump at the front edge. You stay a player throughout.
- [ ] **Coming back:** step back on. After about a second you look normal again, with the same player number.
- [ ] **Walking round:** in "Cross the floor", walk round the pits off the floor and step back on near the door. The
      challenge resets. Stepping off and back on in the same place doesn't.
- [ ] **Debug:** with `?debug=true`, a spectator is tinted like any player, with no fade.
- [ ] **Counting:** with one player on the floor and one off, `game.players.active` is 1.

If any of these fail, tune the settings as "Spectator margin and hold aren't proven on a real camera" in [outstanding issues](../outstanding-issues.md) says.

## Player effects

The rules demo's Effects stage has floating items to wave a hand into for the item effects, and tiles on the floor to walk onto for the player effects, and shows how many players there are. The automated fake camera shows one photo at a time, so it can't show any of this.

- [ ] **Two people crossing:** freeze one of two people on the ice, then have them cross. Note whether the freeze stays with the right person. They can swap ([player tracking](../player-tracking.md#limits)), but note how often.
- [ ] **Removal surviving a lost track:** walk onto the pit, then step out of shot briefly and back to about the same place. You stay removed, and the count says so. Further away, you rejoin as someone new.
- [ ] **Falling:** you fall straight down from where you stood, and your image stops following you as it starts. With everyone removed, the stage starts again after 2 s, and everyone returns.
- [ ] **Spin away:** with "Mirror picture" both on and off, walk onto the boulder tile. You turn about your body, not the middle of the screen, and leave upwards.
- [ ] **Freeze and unfreeze:** walk onto the ice tile. Your image stops, and things you were over act as if you had left. After 3 s you return to the live camera, and must leave and come back to anything you are already over.
- [ ] **Lamp at the boundary:** hold a hand at the edge of the lamp and sway it. It doesn't flicker on and off.
- [ ] **Static at distance:** walk onto the static tile near the camera and far from it. The blocks are the same size on screen, and it flickers, unless reduced motion is on.
- [ ] **Invisible:** walk onto the ghost tile: you fade out, and can still set off other things, and return after 3 s.
- [ ] **Quake on a jump:** jump. Everything shakes, and you can still walk behind and in front of floor items while it does.
- [ ] **Speed:** with `?showFps=true` (the readout without the debug aids), quake a player's image, or give them a filter highlight, in a large window. Look for stutter that the frame rate readout doesn't show, as a filter's cost falls on the browser's drawing rather than on the vision loop.
- [ ] **Reduced motion:** with the system's reduce-motion setting on, falls and spins jump to their end, nothing shakes, static holds still, and the stage can still be finished.

## Without a working camera

- [ ] Open another app that holds the camera (a video call), then New game or Continue into a camera
      scene: the game shows without the preview or silhouette, the console warns once that the camera
      could not start, and clicking a stage link still enters the stage.
- [ ] Set a camera scene's `fallback` to `"mouse-feet"` and repeat: once the camera fails, moving and dragging the
      mouse fires its foot and jump rules.
- [ ] In the rules demo's Walk around, with `?noCamera=true`: a footprint follows the mouse, shrinking and flattening
      towards the back, and passes behind the posts; a drag lifts it over a shadow and lands it where the drag ends.
      In Bridge across lava it is blue, and a foot barely touching a section counts as on it.
- [ ] With the camera free again, reload: camera mode works as before.

## The HUD

- [ ] With the camera on and no `?debug`, the HUD shows no frame rate, and the game shows no readout or feet
      markers. In the menu, **Debug mode** shows the readout, the feet markers and the tinted silhouette, and unticking
      it hides them. With `?debug=true`, they start on.
- [ ] Every icon button (☰, ⧉, full screen, ✕) shows a tooltip on hover. Full screen's icon changes (corners out, then
      in) once the game is full screen.
- [ ] **✕** asks, then steps back: a challenge picked in Magic Trifle stage 3 to its stage, a stage to the overview,
      the overview to the landing page. Cancelling changes nothing.
- [ ] **Pick a scene** lists the title and overview, then each stage and challenge with its label (eg. "Stage 1:
      Ring collection"). Locked ones (🔒) can't be picked. **Go to scene** opens one; on a completed one (✓) it is
      disabled and **Reset** is enabled, which makes it playable again.
- [ ] Set Magic Trifle stage 3's `challengeChunking` to `1` locally, then go to its second challenge: it shows first.
      Revert the edit afterwards.
- [ ] **Keyword:** in a Magic Trifle challenge, type its answer and Submit: it is solved. In the Demo scenes' QR
      stage, submit `sesame`: the QR rule fires. While typing, the letters glow at the top of the game; untick **Show
      typing** and they go.
- [ ] **Camera:** with two cameras, pick the other and Select: the game reloads where it was, with that camera and its
      calibration. **Recalibrate**, then Save and close: back in the game, with the new floor.
      In a game the camera is optional for, pick **No camera** and Select: the game reloads without the camera, and the
      list still shows No camera. Pick a camera and Select: it reloads with the camera again.
- [ ] **Scene list:** go to a stage from the map (not the menu), then open the menu: **Pick a scene** shows that
      stage. Clicking to the right of **Show typing** doesn't toggle it.
- [ ] **Pop-out:** on a machine with two screens, press ⧉ (allow pop-ups if asked). The menu opens in its own window,
      and ☰ and ⧉ hide in the game. Go to a scene and submit a keyword from it; the questions show in that window.
      Close the window: ☰ and ⧉ come back. With pop-ups blocked, ⧉ says so and the menu stays.
- [ ] On a phone-width window, nothing in the bars or the menu runs off the screen.

## Weather

The rules demo's Weather stage steps through every type every 30 s: wait, or
set the `every` shorter locally. Use a real person, with the camera on. See [weather](../weather.md).

- [ ] **Band layering:** in rain or snow, walk from the front of the floor to the back. The weather falls in front of
      you when you are further back than it, and behind you when you are nearer than it, with no pop as you cross a band.
- [ ] **Fog holes follow:** in the fog of war phase, the clear patch stays round on the floor and follows you, and a
      second person gets their own. With nobody in shot, the screen is fully covered.
- [ ] **Smoke at the ankles:** in the smoke phase, it hides your ankles and shins but not your waist.
- [ ] **Frame time under a blizzard:** in the blizzard phase on a target laptop, with `?showFps=true`, the frame time stays
      under 16 ms. If not, note it in [outstanding issues](../outstanding-issues.md).
- [ ] **Safe mode:** in the storm phase, **Menu**, **Reduce flashing: on** slows the lightning (4 s apart at least) and
      lightens the dark at once, with no reload. Turn it off and they return. The landing page's checkbox agrees with it.
- [ ] **Scene renderer picker:** at `/scene-renderer`, tick snow, set 1.0 and the extents to `fill`, and copy the JSON
      into a scene's `weather`: it looks the same in the game.

## Running the automated browser suite

The suite runs the real vision pipeline in Chromium against a fake webcam, so it needs no
physical camera. CI runs it after the quality gate, on a runner without a GPU
([browser tests](../dev-overview.md#browser-tests)).

```bash
npx playwright install chromium  # once
scripts/run-browser-tests.sh
```

- Each run downloads the vision model (BodyPix MobileNetV1 by default), so it needs network access.
  On Apple Silicon the suite takes about 2–3 minutes.
- The config uses port `5180` and reuses a dev server already running there.
- On macOS the config enables Metal and WebGPU, because headless Chromium otherwise falls back to
  software WebGL and tracking becomes too slow to test.
- `E2E_STATIC=1 scripts/run-browser-tests.sh` runs the suite against the static build (`npm run build` and
  `npm run preview`) instead of the dev server. The rules demo specs need no vision model.
- A failure writes a trace under `test-results/`. Open it with
  `npx playwright show-trace test-results/<test>/trace.zip`.

What the suite proves:

| Test                                                | Proves                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Landing page starts the game at `/play`             | The landing page and route split work in a real browser                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Shows the preview and runs the silhouette loop      | The fake camera reaches the preview, and segmentation draws frames                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Debug changes the mask type                         | The loop survives the mask-type change with no model errors                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Preview off keeps the camera running                | Hiding the preview does not stop segmentation                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Camera-off scene stops, returning reacquires        | The track ends on the camera-off scene, and a live stream returns                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Switching the fake camera image changes the preview | The harness controls the image the app receives                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Preview below the HUD                               | The camera preview starts below the HUD's top-right bar, and the menu opens clear of it on the left                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Recordings (`recordings.spec.ts`)                   | Record, Stop and Download in the debug HUD give a zip with the video, a mask per person per frame and the tracked players; the video frame at each recorded frame's time matches the model's input to within about a frame                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Effects (`effects.spec.ts`)                         | Item effects at two sizes, in a second column, through re-renders, resets and fades, with reduced motion; a fake camera for falling, spinning, freezing, static, rewards, and a removed player staying removed                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Rules demo (`rules.spec.ts`)                        | The candles, balloons and pits play by mouse; the balloons and pits show the shared grid reset first, counting 3-2-1 after Start, again after a pit and a reload; mouse-feet resting on a reset scene's start finish it without moving; bridge across lava is walked by mouse-feet, with section 4 appearing through static, the full-screen warning, the fall and the door; scene state is kept, and resets on show; the mouse passes through empty foreground but not through drawn elements; a pit laid on the floor counts only where it is drawn; rings are collected by standing near them, spin away, and the 30 s timer and 10 s score screen run under a fake clock |
| Landing (`landing.spec.ts`)                         | Indicators show on tiles and landing pages; "Play without the camera" starts a camera-optional game with the camera off                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| HUD pop-out (`hud.spec.ts`)                         | The menu pops out to its own window, drives the game from there (the typing shows in the game), and ☰ comes back when the window closes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Demo scenes, 2D stages (`demo-no-camera.spec.ts`)   | The 2D demo stages play through by mouse, without the camera                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Jump and duck (`jump-and-duck.spec.ts`)             | Obstacles cross and the score rises; the pointer meeting one costs a life; three lost restart the run; the target completes it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Camera (`camera.spec.ts`), scroll check             | A challenge's scroll draws its paper and text in front of the players                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Floor (`floor.spec.ts`)                             | Floor items stand on their floor spots, scaled for depth; the player sorts among them in one stacking context; items off the floor stay in front and clickable; player 1's position reaches the template; the debug view outlines and shades the floor; Walk around's tiles cover the floor, and its spring sends the player back to the start; the trifle's river, bank and forest stand on the floor in its overview and shared scene; someone off the floor is a spectator, hidden or shown with their look, and not counted; the mouse-feet avatar follows the mouse on the floor, smaller and sorted behind at the back, and lifts through a drag                       |

The suite does not prove that a physical camera works, that a real player's body is segmented
accurately, or that the model download succeeds on every network. Cover those with the manual
checks above.

## Fixtures from recordings

A debug recording (see [camera mode](../camera-mode.md)) can become a vision test fixture, so a fix is measured
against real footage rather than judged by eye. Unzip the recording, then run BodyPix on the stretches that show the
problem (it runs on the CPU, at about a second a frame, and needs ffmpeg):

```sh
node scripts/recording-fixture.ts <unzipped recording> tests/data/recordings/<name>.json 20.9-23 43-46
```

A recording made with `recordingModelFrames=true` gives BodyPix the very pictures the model had (its `inputs/`
JPEGs), at about 60–180 MB a minute; otherwise each frame is read from the video at its time, to within a frame.

Each frame keeps BodyPix's hand pixels, with their labels, and its pose wrists. `tests/RecordedHands.test.ts` scores
hand-finding on them; its thresholds sit just below what the current code achieves, so a change that does worse
fails.

Tracking and positions need no model: the recording already holds what the model found. This keeps each frame's
people, cut down to their outline's size, centre and ground point:

```sh
RECORDING=<unzipped recording> FIXTURE=tests/data/recordings/<name>-tracking.json npx vitest run tests/tools
```

`tests/RecordedTracking.test.ts` replays such fixtures through the depth follower and the tracker. Session write-ups in `sessions/` say which recordings exist and what each shows.

Both print what they measure, beside the thresholds they hold, only when asked:
`FOOTSTEPS_REPORT=1 npx vitest run --silent=false tests/RecordedHands.test.ts tests/RecordedTracking.test.ts`.
