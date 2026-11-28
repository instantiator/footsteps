# Camera session 2: report (2026-11-28)

Stage 11 of `docs/prompts/003.00.03.plan - behaviour and scale fixes.partial.md`, following
[the instructions](2026-11-28-camera-session-2.instructions.md). It checks session 1's fixes on a real camera, and the
demo's person-sized scenes at life size, and tries the scale spike.

## Set-up

- **Branch:** `003.00.05-debug-recordings`, with `?debug=true&recordingScreen=true`.
- **Camera:** the same Microsoft LifeCam HD-3000 as session 1, 1280 × 720, not mirrored, behind the floor. It sits
  high on a shelf on an awkward mount, so it was hard to re-aim, and the floor is seen at an angle: its back edge drops
  from 56% to 66% of the picture's height, left to right.
- **Floor:** calibrated again after re-aiming, with its real width and depth.
- **Dev server:** it had been running since session 1, and Vite reads `.env` only when it starts, so the first
  recordings (R1, R2) ran with the old depth settings (700 ms, 2). It was restarted before R2b.

## Recordings

The zips are in the tester's `~/Downloads`, not in git. Each holds the camera, the game's screen (`screen.webm`), and
what the game saw in each frame; open them at `/replay`.

| #   | File (`footsteps-recording-2026-11-28T…`) | Step                                          |
| --- | ----------------------------------------- | --------------------------------------------- |
| R1  | `18-25-47-422Z.zip`                       | 1: screen recording, in Walk around           |
| R2  | `19-02-42-024Z.zip`                       | 2: depth and stand-ins (old settings)         |
| R2b | `19-12-41-239Z.zip`                       | 2 again, camera re-aimed, new settings        |
| R3  | `19-16-11-451Z.zip`                       | 3: rings                                      |
| R4a | `19-21-00-033Z.zip`                       | 4: pits, the path to the door                 |
| R4b | `19-24-24-867Z.zip`                       | 4: pits, stepping into a pit                  |
| R5a | `19-30-54-151Z.zip`                       | 5: pits door, the mat in front                |
| R5b | `19-32-13-046Z.zip`                       | 5: pits door, the mat beside                  |
| R5c | `19-33-23-782Z.zip`                       | 5: pits door, a hand on it                    |
| R5d | `19-35-00-918Z.zip`                       | 5: pits door, a foot on it                    |
| R5e | `19-39-57-963Z.zip`                       | 5: bridge door                                |
| R6  | `19-45-36-802Z.zip`                       | 6: bridge, with a step onto the lava          |
| R7  | `19-47-44-426Z.zip`                       | 7: Walk around's spiral and Near post         |
| R8  | `19-49-59-343Z.zip`                       | 8: pits with `playerScale=0.6&motionGain=1.5` |

## Results

| Step | Check                | Result | Notes                                                                                                        |
| ---- | -------------------- | ------ | ------------------------------------------------------------------------------------------------------------ |
| 0    | Set-up               | Pass   | Hands found with arms raised at the back; a hand now and then missed for a frame                             |
| 1    | Screen recording     | Pass   | `screen.webm` recorded beside the camera; the replay page plays both in step                                 |
| 2    | Depth and stand-ins  | Pass   | On R2b: one player throughout, held for 3 single frames, never replaced; the head found in 208 of 218 frames |
| 3    | Rings                | Pass   | As easy to collect by hand as by standing on the shadow                                                      |
| 4    | Pits                 | Pass   | The zig-zag path felt fair, the pits dangerous; the fall came in the frame the player crossed into the pit   |
| 5    | Doors                | Pass   | All four ways open the pits door; the bridge door opened on arrival, though its ways can't be tried apart    |
| 6    | Bridge               | Pass   | Crossed; the lava warning (the player turns to static) came at once, and stepping back cleared it            |
| 7    | Spiral and Near post | Part   | The spiral fired 0.3 s after the player reached it; the Near post lights only from behind it                 |
| 8    | Scale spike          | Keep   | Jerky in places, and a misstep into a pit; kept, off by default, to develop                                  |

## Findings

- **G1. Head out of shot loses the player.** Re-aiming the camera down (session 1's F7) cut the head off at the back of
  the floor. With arms raised there, BodyPix lost the player for 2.4 s (R2, 19.4–21.8 s), and they came back as a new
  player. Once the camera saw all of them, head and raised hands included, there was no loss (R2b). The camera must see
  the whole player, raised arms included, all over the floor; the set-up guidance should say so.
- **G2. A false person, once.** For one frame, BodyPix reported a "person" off the floor at the far left (R2, 19.2 s),
  shown as a spectator. Session 1 had none. Not worth exclusion zones yet.
- **G3. Hands at the picture's edge.** With hands raised past the top of the picture, their markers stay at the top
  edge: the model labels the hand or wrist pixels left at the edge. A hand that leaves the picture shouldn't be tracked.
  Both hands were found in 133 of 238 frames while collecting rings (R3).
- **G4. Stage links open by accident.** On the stage menu, the links respond to a hand at once, so walking back across
  it opened another stage in five recordings (R4a, R5b, R5c, R5d, R6).
- **G5. The Near post counts feet over it on screen.** From behind, a player's feet appear over the post, and it lights;
  in front, they appear below its base, and it goes off (R7). It needs a floor mat round its base, as the doors have.
- **G6. Door mats are shallow.** The pits door's front mat is about 0.3 m deep; standing just in front of it, the
  player's position flickered across its edge, restarting the 0.5 s hold (R5a). On the bridge, the landing is so
  shallow that the front mat can't be reached without the side mat or a hand first. Mats about 0.5 m deep would help.
- **G7. The mouse couldn't press Start with a camera on.** The shared reset's Start rule listened only for feet, so with
  a camera the tester had to walk onto Start and back to the laptop to record. Fixed during the session: it also takes
  `mouse-enter`.
- **G8. Recording means walking to the laptop.** Each recorded step needed a walk back to press Record, and again to
  stop. A countdown before recording starts, or a gesture to start and stop it, would save time.
- **G9. The debug readouts are cut off.** The stats line and the list of people are pinned to the camera picture's
  corner, which is off screen when the floor is enlarged to fill the scene. They belong in the window's corner.
- **G10. Recordings don't say which rule fired.** The bridge door opened (R5e), but not which way: the recording holds
  what the game saw, not what it did. Recording each rule that fires would answer that.
- **G11. Falls are flat.** A falling player drops straight down the screen. They'd look better clipped at their floor
  line, disappearing into the floor where they stood, and shrinking a little as they go.
- **G12. Standing items look pasted on.** The life-size doors are drawn flat to the screen, so on a floor seen at an
  angle they look disconnected from it. They'd look better standing in the floor's perspective, facing its front; and
  items could be turned to any angle, for internal walls and the like.
- **G13. The replay page** needed its two videos side by side to compare them (fixed during the session), and would be
  quicker to navigate with a timeline: a bar per player, and a frame marker that can be dragged.
- **G14. The scale spike** (R8). `motionGain` 1.5 moved the player 1.5 times as far as they walked: they covered the
  scene from about two thirds of the floor (x 25–80 real against 13–95 placed; depth 95–29 against 117–19). The gain
  multiplies the depth follower's steps, so movement felt jerky, with steps up to 28 units, which led to a misstep into
  a pit (15.5 s). Near the edges it also places the player past the floor's edge. The doors looked very large beside
  a player drawn at 0.6.
  - **What the tester wants** is `playerScale` alone, with `motionGain` 1: walking the whole floor to cover the whole
    scene, but drawn smaller, for a sense of space, so the things they reach for can be smaller too.
  - **Person-sized items should shrink with the player,** but not floor tiles and areas, which must still cover their
    places: the `scale.*` template values could take `playerScale` into account.

## Decisions and actions

| Finding | Action                                                                                                                                         | Where           |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| G1      | Say in the set-up guidance that the camera must see the whole player, raised arms included, everywhere                                         | Stage 12        |
| G2      | Watch for more; exclusion zones (990) if they recur                                                                                            | Future sessions |
| G3      | Drop a hand whose pixels touch the picture's edge                                                                                              | 995             |
| G4      | A short hold on the stage menu's links                                                                                                         | 995             |
| G5      | A floor mat round the Near post's base                                                                                                         | 995             |
| G6      | Door mats about 0.5 m deep; a deeper bridge landing                                                                                            | 995             |
| G7      | Done: Start also takes the mouse                                                                                                               | This PR         |
| G8      | A countdown before recording, or a gesture                                                                                                     | 995             |
| G9      | Pin the readouts to the window                                                                                                                 | 995             |
| G10     | Record each rule that fires                                                                                                                    | 995             |
| G11     | Falls clipped at the floor line, shrinking a little                                                                                            | 995             |
| G12     | Standing items in the floor's perspective, and turnable                                                                                        | 995             |
| G13     | Done: side by side. The timeline is in 995                                                                                                     | This PR, 995    |
| G14     | Keep the spike, off by default. Try `playerScale` alone; smooth placed movement; keep it on the floor; size person-sized items with the player | Session 3, 995  |
