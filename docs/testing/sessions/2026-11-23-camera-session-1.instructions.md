# Camera session 1: instructions (2026-11-23)

The steps given, one at a time, during camera session 1 (stage 6 of
`docs/prompts/003.00.03.plan - behaviour and scale fixes.partial.md`). What was found is in
[the report](2026-11-23-camera-session-1.report.md).

**Purpose:** check on a real camera that a player on the floor stays a player and isn't drawn see-through, and record
footage to tune and test against.

**Before you start:** run the dev server (`npm run dev`) on `003.00.05-debug-recordings`, which has the recorder. Each
recorded step ends the same way: click **Stop**, then **Download**, and note the zip's name.

## 1. Set up

1. Open <http://localhost:5173/game/rules-demo> and choose the camera there.
2. Open the calibration page from there. Drag the four corners onto a rectangle on the floor, and enter its width and
   depth in metres.
3. Open **Walk around** with `?debug=true`.
4. Check you can see the list of people (top left), the camera preview (top right, below the menu bar), and **Record**
   in the menu bar.

Report what you see, and anything odd.

## 2. Stand still (recorded)

1. Click **Record**.
2. Walk to the middle of the floor, and stand still for 10 s with your arms relaxed.
3. Walk out, then **Stop** and **Download**.

Watch: do you turn see-through at any point? Does the green depth line stay put?

## 3. Each corner (recorded)

1. Click **Record**.
2. Walk slowly to each corner of the rectangle in turn, pausing about 3 s at each.
3. Walk out, then **Stop** and **Download**.

Watch: do you turn see-through anywhere, especially at the front corners and near the edges?

## 4. Front to back (recorded)

1. Click **Record**.
2. From the front middle of the floor, walk slowly straight to the back, then straight to the front. Do it twice.
3. Walk out, then **Stop** and **Download**.

Watch: does the green depth line follow you smoothly, or lag and jump?

## 4b. Front to back with shorter depth settings (recorded)

Added during the session, after step 4 showed the depth lagging.

1. Add `&cameraDepthWindowMs=300&cameraDepthDeadband=1` to the address, keeping `?debug=true`.
2. Click **Record**, walk front to back and back once, then do two jumps on the spot in the middle of the floor.
3. Walk out, then **Stop** and **Download**.

Watch: does it feel less laggy? Keep these settings for the rest of the session.

## 5. In front of the TV, and waving (recorded)

1. Click **Record**.
2. Stand in front of the TV, or wherever the background is busiest, for about 5 s.
3. Still there, wave both hands slowly above your head, then out to your sides, for about 10 s.
4. Walk to the middle of the floor and wave the same way there.
5. Walk out, then **Stop** and **Download**.

Watch: do the hand markers stay on your hands?

## 6. Play the games (recorded)

1. Open **Avoid the pits**, with the same settings in the address.
2. Click **Record**, and play for up to about 50 s: step over a pit, and into one on purpose.
3. **Stop** and **Download**.
4. Do the same for **Bridge across lava**.

Watch: does stepping on things register quickly enough? Chrome may block the second download from the page: allow it
from the download icon in the address bar.
