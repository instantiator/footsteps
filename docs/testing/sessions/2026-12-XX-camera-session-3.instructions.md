# Camera session 3: instructions (2026-12-XX)

The steps for camera session 3, to follow one at a time. What is found goes in the report,
`2026-12-XX-camera-session-3.report.md`; rename both files with the session's date.

**Purpose:** check on real hardware everything built since session 2 that the automated suites can't show. That
means a real webcam, a real room, Safari, and a phone or tablet. Each step is one outstanding issue (or one of
session 2's fixes). When a step passes, the issue it names can go from `docs/outstanding-issues.md`.

**Before you start:**

- You need: a laptop with its webcam (or a USB webcam), Chrome and Safari, a phone or tablet, a second person for the
  steps marked **two players**, and a tape measure.
- Run the dev server (`npm run dev`) on `main`, and open every game page with `?debug=true&recordingScreen=true`.
- A recorded step ends the same way: click **Stop**, then **Download**, and note the zip's name. Recordings can be
  reviewed at <http://localhost:5173/replay>.
- Note in the report, for each step: passed or not, and what you saw. A screenshot or recording helps for anything
  that looks wrong.

## Quick questions first

Sessions 1 and 2 (`2026-11-23-camera-session-1.report.md`, `2026-11-28-camera-session-2.report.md`) already showed a
good deal: both were played on the LifeCam from behind the player, in Chrome. A still player stayed steady (1–5 px over
10 s); walking off the floor made a spectator; no phantom people appeared; the head was found in 208 of 218 frames;
positions, pits, doors and the bridge worked from behind; the lava's static worked on one player; and standing on the
demo's floors and tiles worked. Answer these before starting. A "yes" to one skips, or shortens, the steps it names
(each step's **Skip if** says which).

- **Q1.** In sessions 1 and 2, did the silhouette ever flicker when still, leave a trail, or look jagged at its
  edges? (No: step 1 shrinks to reading the fps and points, and the `movenet` comparison.)
- **Q2.** Is the camera still behind the floor, facing the players' backs? (Yes: step 3 is covered by steps 2 and 6,
  which are then played from behind; only F5's hand labels, already known, remain.)
- **Q3.** Walking round the Near post in session 2 (R7), did you ever see yourself drawn on the wrong side of it, or
  flicking between sides? (No: step 5's sorting passes; only its non-16:9 surfaces check remains.)
- **Q4.** Have you made a recording since 003.03.07 (PR #46)? Did its countdown read from across the room, the
  readouts sit in the screen's corner, and the replay show the rules on its timeline? (Yes to each: skip steps 12, 13
  and 14 in turn.)
- **Q5.** Have you played the rules demo by camera since 003.03.07? If so, which of these looked right: the stage
  links' hold, the Near post's mat, the deeper mats, falls into pits and lava, the doors in perspective, a smaller
  player size? (Each one that did: skip its step, 9, 10, 11, 15, 16 or 17. Step 11's new landing is still owed.)
- **Q6.** Have you played the demo's **Videos** stage in Safari, or a video with sound? (Yes: step 19 shrinks to
  what wasn't seen.)

Note the answers at the top of the report.

## 0. Set up from the planner

The issue: _the setup planner is not checked against a real room_.

1. Open <http://localhost:5173/setup>, enter the room, the players and the camera, and switch the screen view to
   **a 2.5D game**.
2. Put the camera where the planner says (height, distance and tilt), and mark the floor it recommends.
3. Choose the camera on <http://localhost:5173/game/rules-demo>, and calibrate: mark the floor's corners, and enter
   its real width and depth.
4. Walk the floor's corners, and stand at the back with both arms raised.
5. Reload the planner.

**Passes when:** the calibrated corners fall about where the planner's 2.5D view put the floor; your feet and raised
hands stay in the picture at every corner; and the planner kept your values over the reload.
**Report:** how far the floor's edges were from the planner's, and whether the floor could have been larger.

## 1. Smoke test and the vision defaults

**Skip if:** Q1 is no; then do only steps 1 and 3 below.

The issue: _camera mode is not proven on a physical camera_. Follow
[Camera smoke test](../manual-testing.md#camera-smoke-test), then:

1. In **Walk around**, stand full length on the floor and read the debug readout.
2. Stand still for 10 s, then walk around, then walk out of the picture.
3. Repeat step 1 with `&visionModel=movenet`.

**Passes when:** the readout shows 2 hands and 2 feet at 10 fps or more; standing still doesn't flicker; walking
leaves no trail; walking out fades you within about a second; and the edges look soft, not jagged.
**Report:** fps and points found with each model, and the lighting.

## 2. Hops and jumps

Still the issue _camera mode is not proven on a physical camera_.

1. In **Jump and duck**'s warm-up, hop on the spot five times, then jump from one stone to the other.

**Passes when:** each hop fires once, and jumping from one stone onto the other fires both.

## 3. From behind

**Skip if:** Q2 is yes, and steps 2 and 6 pass from behind.

The issue: _tracking from behind is not proven on a real camera_. Follow
[From behind](../manual-testing.md#from-behind).

**Passes when:** feet and heads are found in about 9 frames in 10, and head and foot interactions and jumps work.
**Report:** what was found, for [ADR 0010](../../ADRs/0010-player-tracking-from-behind.md).

## 4. Player effects (two players, recorded)

The issue: _player effects are unproven on a real camera_. Follow
[Player effects](../manual-testing.md#player-effects).

1. Click **Record**, and walk past each other twice while an effect runs on one of you.
2. **Stop** and **Download**.

**Passes when:** the effect stays on the same player as you cross, and nothing stutters.

## 5. Floor sorting and surfaces

**Skip if:** Q3 is no, for the sorting; and no non-16:9 screen is to hand, for the surfaces.

The issues: _floor placement's sorting isn't proven on a real camera_ and _floor surfaces aren't checked against a
real floor_. Follow [Floor-placed items, on a real camera](../manual-testing.md#floor-placed-items-on-a-real-camera)
and [Floor surfaces, on a real camera](../manual-testing.md#floor-surfaces-on-a-real-camera), on a screen that isn't
16:9 if one is to hand (the laptop's own screen, or a resized window).

**Passes when:** you sort in front of and behind the posts without flicker as you walk round them, and the floor's
tiles and edges line up with the real floor's.

## 6. Jump and duck (recorded)

The issues: _jump and duck's thresholds aren't proven on a real camera_ and _jump and duck's first obstacles missed
by a still mouse: not reproduced_.

1. Click **Record**, and play a run of **Jump and duck** by camera: jump the snowballs, duck the bats.
2. **Stop** and **Download**.
3. Without the camera (`?noCamera=true`), open the stage, put the mouse in the snowballs' lane, and leave it still for
   the whole run.

**Passes when:** a jump clears a snowball and a duck clears a bat, and standing in the way of either costs a life;
and the still mouse loses a life to the very first obstacle in its lane.
**Report:** for the still mouse, whether the game was full screen and whether the mouse had moved since the stage
opened.

## 7. Balloons, effects and the overview's candles

The issue: _three demo stages aren't proven on a real camera_.

1. In **Balloons**, pop balloons by hand.
2. In **Effects**, reach each floating item by hand, from the front, back and both sides of the floor.
3. On the demo's stages overview, hold a hand over a candle's tip.

**Passes when:** a hand pops a balloon; every floating item is in reach without stretching; and the candle lights.

## 8. Hands at the picture's edge (G3)

Session 2's fixes, from here to step 18: the issue _camera session 2's fixes aren't checked on a real camera_.

1. In **Walk around**, stand at the back of the floor, and raise a hand until it leaves the top of the picture.

**Passes when:** no hand marker sticks to the picture's top edge as the hand leaves.

## 9. Stage links' hold (G4)

**Skip if:** Q5 says the stage links' hold looked right.

1. On the demo's stages overview, pass a hand over a stage link without stopping.
2. Then hold a hand over it.

**Passes when:** passing over opens nothing, and holding for half a second opens the stage.

## 10. The Near post's mat (G5)

**Skip if:** Q5 says the Near post's mat looked right.

1. In **Walk around**, stand on the mat round the Near post, in front of it, then behind it.

**Passes when:** the post lights from either side, and goes out as you step off.

## 10a. A mat under a standing item

New in 005.04.01: floor areas count for the camera through anything drawn over them. No quick question skips it.

1. In **Walk around**, stand on the Near post's mat just behind the post, so the post is drawn over your feet and
   that part of the mat.
2. Step sideways along the back of the mat, staying behind the post, then step off it.

**Passes when:** the post lights while your feet are on the mat, even where the post covers them, and goes out as you
step off.
**Report:** any spot on the mat where the post didn't light.

## 11. The deeper mats and the bridge's new landing (G6)

**Skip if:** never wholly: Q5 can skip step 1 below, but the new landing is untried.

1. In **Pits** and **Doors**, stand on each door's front mat without touching a pit or the lava.
2. On **Bridge across lava**, cross section by section to the landing, and open the door.
3. Then try stepping straight from section 3 to the landing.

**Passes when:** each mat can be stood on safely; the bridge can be crossed; and section 3 is too far from the landing
(since 004.01.02, `68 0 100 32`) to step across.

## 12. The recording countdown (G8, recorded)

**Skip if:** Q4 says the countdown read from across the room.

1. Click **Record** from the laptop, then walk to the back of the floor.

**Passes when:** the countdown's numbers can be read from the back of the floor, and recording starts after it.

## 13. Readouts in the corner (G9)

**Skip if:** Q4 says the readouts sat in the corner.

1. Open **Walk around** with `?debug=true`, on a floor whose crop enlarges the picture.

**Passes when:** the frame readout and the people readout sit in the screen's top-left corner, not off the edge of the
enlarged picture.

## 14. Rules on the replay (G10, G13)

**Skip if:** Q4 says the replay showed the rules.

1. Replay a recording from step 11 at <http://localhost:5173/replay>.

**Passes when:** the timeline shows each player's bar and the rules that fired, and dragging its marker moves the video
there when it's dropped.

## 15. Falls into pits and onto lava (G11)

**Skip if:** Q5 says falls looked right (but answer its **Report** anyway).

1. In **Pits**, walk into a pit; on the bridge, step onto the lava and stay.

**Passes when:** you fall into the floor, clipped at your feet, and come back at the start.
**Report:** whether the clip follows your drawn feet when the player size isn't 1 (the issue _a fall's clip follows
the camera's feet, not the drawn player's_).

## 16. Doors in perspective (G12)

**Skip if:** Q5 says the doors looked right.

1. In **Doors**, walk round the doors.

**Passes when:** each door stands on the floor in its perspective, turned as the game sets it, and opens from in front,
beside and behind as the game says.

## 17. Player size from the calibration page (G14)

**Skip if:** Q5 says a smaller player size looked right.

1. On the calibration page, set a player size below 1, and play **Walk around**.

**Passes when:** you're drawn smaller, and still stand where your feet are on the real floor.

## 18. Dialogs by hand

New in 004.01.02.

1. Open Nanny's Magic Trifle with the camera on, and open a stage whose challenge shows a scroll.
2. Hold a hand over the scroll's **Next page** arrow.

**Passes when:** a circle marks each of your hands while the scroll shows; a ring fills round the arrow as you hold;
and after about a second the page turns. An overview or stage dialog shows in front of you, not behind.

## 18a. Dialog arrows with the preview shown

New in 005.04.01: the camera preview and the hand circles draw over dialogs. No quick question skips it.

1. Open Nanny's Magic Trifle with the camera on and the preview shown (the default), and open a stage whose challenge
   shows a scroll.
2. Hold a hand over the scroll's **Next page** arrow, then, on the next page, over its **Previous page** arrow.

**Passes when:** the preview stays in its corner over the scroll, nothing in the scene covers it; a circle marks each
hand over the scroll; and each arrow fills its ring and turns the page.

## 19. Videos and transitions (two players)

**Skip if:** Q6 is yes, for what was seen; but not step 2, as transitions changed in 005.04.01.

The issue: _videos and transitions are unproven on real browsers and a real camera_.

1. In Chrome, play the demo's **Videos** stage: the view screen with two players, and the NPC's mat from in front and
   behind.
2. Watch each scene change with players in view: each transition hides the players with the rest of the scene,
   and any dialog or scroll showing.
3. Repeat step 1 in Safari.

**Passes when:** videos with sound play once the landing page's Play was clicked; each transition looks right with
players in it; and in Safari the NPC's background is transparent, and a video in 3D perspective doesn't flicker.

## 19a. QR codes

QR codes haven't been tried on a real camera. On the demo's landing page, use **Download QR codes**. Print
`hello.qrcode.png` and `hello.aztec.png` side by side, each about 9 cm across, and `public/games/rules-demo/qr/codes.svg`
at 100% on A4.

1. Play the demo's **QR codes** stage. Hold up the "hello" QR code, then the "hello" Aztec code, at 1 m, 2 m and 3 m
   from the camera, flat on and turned about 45° away, in the room's usual light. Note the furthest distance each is
   still outlined, and whether the card stays on it as it moves.
2. Cover the lamp with a code and hold it still; bring a code near the door, then take it away (it closes after a
   second); then show "sesame".
3. Show a code on a phone at full brightness.
4. Note the HUD's fps with codes in view, against the Videos stage's fps.
5. Repeat step 1 with `?qrReader=native`, in Chrome (the camera's `<video>` element's `data-qr-reader` says which reader is in use). Note whether the
   browser's reader reads further or less far, and the fps.

**Passes when:** codes read from at least 2 m flat on; the lamp lights, the door opens and closes, and "sesame"
completes the challenge; the phone's code reads; and the fps stays within about 10% of the Videos stage's. Record
which of QR and Aztec reads further, and whether `native` beats `zxing` on this machine.

## 19b. Sliding things hero

The sliding shapes haven't been played by camera. Shapes ride at chest height, so in camera mode one should line up
with the player's own chest in the picture as it reaches their depth.

1. Play Party games' **Sliding things hero** stage, and note how its smoke (0.6) looks; then Ring collection's. Stand mid-floor on one rail, and let shapes come to you. Touch them
   with a hand, then with your body, then step on a shadow.
2. Try touching a shape well before it reaches your depth (a stride in front of you), and well after it has passed.
3. Note whether a touch ever scores twice, and how the speed feels at the start and in the last 15 s.

**Passes when:** shapes are reachable at chest height and score when touched at about your depth, but not a stride
away; each touch scores once, with sparks and a pop; and the last 15 s are hard but possible. Tune `data.reach`,
`startY` and the speed knobs (`baseMs`, `minMs`, `speedUp`, `baseGapMs`, `minGapMs`, `gapSpeedUp`) in the stage's data
from what you find.

## 20. Recording in Safari

The issue: _debug recordings are unproven in Safari_.

1. In Safari, with `?debug=true&recordingModelFrames=true`, record 10 s of **Walk around**, then **Download**.
2. Open the zip at <http://localhost:5173/replay>, and step a few frames on.

**Passes when:** the video plays, `recording.json` lists frames with players, and the replay shows the picture the
model was given for each frame.
**Report:** the zip's size, for the cost of `recordingModelFrames`.

## 21. Phones, tablets and sleep

The issue: _device notices and resuming after sleep are unproven on real devices_. Follow
[Landing, progress, and keep-awake](../manual-testing.md#landing-progress-and-keep-awake) on a phone or tablet, then:

1. On an iPhone, start a game and tap **Full screen**.
2. On the laptop, start a camera game, close the lid (or let it sleep) for a minute, and open it again.
3. Turn the network off, and open a game's landing page.

**Passes when:** a device that can't keep the screen awake says so once; the iPhone fills the screen as well as it
can; the camera and tracking come back after sleep; and the offline warning shows.

## 22. Optional: measuring cameras

Only if the cameras are to hand. These are the issues _the LifeCam HD-3000's SD field of view is an estimate_ and
_every Mac's FaceTime camera matches the MacBook Pro's rows_.

1. With the LifeCam at SD, measure the width of a wall it shows from a known distance (the planner's field-of-view
   check), and note the field of view it gives.
2. On another Mac, do the same with its FaceTime camera.

**Report:** each camera's measured field of view, for [webcams](../../webcams.md).
