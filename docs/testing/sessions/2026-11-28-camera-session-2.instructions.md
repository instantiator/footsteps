# Camera session 2: instructions (2026-11-28)

The steps for camera session 2 (stage 11 of `docs/prompts/003.00.03.plan - behaviour and scale fixes.partial.md`),
to follow one at a time. What is found goes in the report, `2026-11-28-camera-session-2.report.md`.

**Purpose:** check session 1's fixes on a real camera, and that the demo's person-sized scenes work at life size:
rings within reach, doors that open every way, and a bridge and pits that still feel dangerous. Then try the scale
spike, and decide its future.

**Before you start:**

- Run the dev server (`npm run dev`) on `003.00.05-debug-recordings`, which has the recorder and the new scenes.
- Open every page with `?debug=true&recordingScreen=true`, so recordings hold the game's screen as well as the
  camera. Clicking **Record** then asks to share the tab: choose this tab.
- Each recorded step ends the same way: click **Stop**, then **Download**, and note the zip's name. If Chrome blocks a
  download, allow it from the download icon in the address bar.
- Afterwards, recordings can be reviewed at <http://localhost:5173/replay>.

## 0. Set up

1. **Camera:** tilt it down or move it back, so your head and raised hands stay in the picture anywhere on the floor
   (session 1 found the head at the top edge mid-floor, and raised hands lost at the back).
2. **Choose the camera** on <http://localhost:5173/game/rules-demo>.
3. **Calibrate again** from there: mark a rectangle on the floor, and enter its real width and depth in metres.
4. **Check:** open **Walk around** with `?debug=true&recordingScreen=true`, stand at the back of the floor, and raise
   both arms.

**Passes when:** your hands' markers show with your arms raised at the back.

## 1. Screen recording

1. In **Walk around**, click **Record** and choose to share this tab.
2. Wave for a few seconds.
3. **Stop** and **Download**.

**Passes when:** the zip holds `screen.webm`, and opening the zip at <http://localhost:5173/replay> plays the game's
screen beside the camera.

## 2. Depth and stand-ins (recorded)

Session 1's fixes F3, F4 and F8.

1. In **Walk around**, click **Record**.
2. Walk from the front of the floor to the back and back again.
3. At the back, raise both arms for 5 s.
4. Walk out, then **Stop** and **Download**.

**Passes when:** the green depth line keeps up with you and slopes with the floor, and you're never shown held or
replaced while in view.

## 3. Rings (recorded)

1. Open **Ring collection**, and click **Record**.
2. Collect five rings by hand, then five by standing on a ring's shadow.
3. **Stop** and **Download**.

**Passes when:** each ring is within reach without stretching or crouching, and is collected within about a second.

## 4. Pits (recorded)

1. Open **Avoid the pits**, and click **Record**.
2. Walk the zig-zag path from the glow at the front left to the door at the back, without falling in.
3. Do it again, and this time step into a pit on purpose.
4. **Stop** and **Download**.

**Passes when:** the path feels tight but fair, the pits feel dangerous, and you fall as soon as a foot is in one.

## 5. Doors (recorded)

On the pits door, then the bridge door, try each way of opening it, one at a time:

1. Stand on the mat in front of the door for half a second.
2. Stand on the mat beside the door.
3. Put a hand on the door.
4. Put a foot on the door.

Record each door's attempts, then **Stop** and **Download**.

**Passes when:** each way opens the door within about a second. Note any that doesn't.

## 6. Bridge (recorded)

1. Open **Bridge across lava**, and click **Record**.
2. Cross the bridge, waiting for section 4 to appear once you reach section 3.
3. Step off onto the lava once, then back.
4. **Stop** and **Download**.

**Passes when:** the bridge fits your feet, the lava warning comes quickly, and it feels dangerous.

## 7. Hazard and near door (recorded)

Session 1's F9.

1. In **Walk around**, click **Record**.
2. Stand on the hazard, then by the near door.
3. **Stop** and **Download**.

**Passes when:** each responds within about a second.

## 8. The scale spike

1. Open **Avoid the pits** with `&playerScale=0.6&motionGain=1.5` added.
2. Play it through.

**Report:** how it feels, especially your hands against your body. We then decide whether to keep the spike, drop it,
or make it a proper setting, and whether calibration should set it.
