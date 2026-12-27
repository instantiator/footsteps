# Unicornica blackout: operator script

A draft. The operator runs _Save Planet Unicornica!_ from the HUD menu (☰), while the host talks to the players from
the [host script](host-script.md). Each scene's manual triggers are in the menu's **Manual trigger** list: pick one,
then **Fire once**. Keywords go in the **Keyword** box. **Complete challenge** finishes the scene on screen.

A creature that finishes giving a clue shows it on a scroll at the top of the screen. The scroll goes when another
creature starts speaking, or the scene ends. In the menu, **Clue scrolls** lists the clues shown in this scene:
**Show clue** brings one back, and **Dismiss clue** hides the one showing. **Operator notes** shows the stage and
challenge on screen, with any reminders for it.

The game's own **guide** (`/game/unicornica/guide`, from the Guide button on its landing page, or in the HUD menu)
puts this script, the other one and the creatures' speeches together, and follows the game as it's played. Its
**setup guide** (`/game/unicornica/setup`) lists, room by room, what to put where before the game.

## Title

1. Wait for the host's welcome.
2. **Start the game**, or a player touches the title. The title music fades out as the game goes straight to the
   distress call: the map doesn't show until the landing is over.

## Landing

### The distress call

The screen shows the Mission Control sign.

1. **Start call**: the phone shows, ringing, until it's answered.
2. **Answer** when a player swipes: the ringing stops, and the caller speaks at once, a few seconds of mumbling.
3. **Call sound** (or **Answer** again) whenever the host wants the caller to speak again. Fire it as often as needed;
   it does nothing while the caller is still speaking.
4. **End call**: the sign shows again.
5. **Complete challenge** once the players have gone to find the spaceship keys.

### The spaceship launch

The view screen shows the view from the front door. A seat's light turns green, with a ding, while a player stands on
its pad, which runs from behind the chair to in front of it, so they can squat there as if seated. If the camera misses
someone, set **Player at seat 1, 2 or 3** on.

1. **Launch** when the players are seated: the ship shakes and roars, the view screen goes to static, then shows the
   take-off (15 s), the journey through space (40 s, to elevator music, with a blinking ship marker crossing from
   Earth to Unicornica) and the landing (15 s), with 2 s of static between them. It ends on the rocky ledge, which
   sets down for 2 s before a bump for touchdown (about a minute and a quarter). The room's lights dim half
   way through the launch, and come back up near the end of the landing.
2. **Reset to before the launch** stops everything, with static on the view screen. **Restart the launch** resets and
   launches again.
3. **Complete challenge** once the players have landed.

### The wizard

The wizard is there from the start, silent and unseen. Until he is filmed he is a caricature, whose head moves as his
recording plays.

1. **Start the wizard** when the players are listening. The first time, he materialises out of static to a strange
   sound (8 s), then speaks. **Pause the wizard** pauses him; **Start the wizard** carries on.
2. When he finishes, he tumbles slowly away on a jet (3 s) as _dun dun dun_ plays, and the stars pop out by themselves,
   faster and faster (about 10 s).
3. **Restart the wizard** puts him back, silent, to speak from the start, and puts every star back. Once he has
   materialised he stays in view, and starts speaking at once.
4. **Complete challenge** once the stars have gone.

### The reindeer-icorns

1. **Bring them in**: the two reindeer-icorns slide in from beyond the sides of the screen.
2. **Speak: reindeer 1** or **Speak: reindeer 2** as the host needs. A speaking reindeer-icorn stops when another
   starts; firing the same one again starts it from the beginning. **Pause speaking** and **Resume speaking** act on
   whoever is speaking. Reindeer 2 has no recording yet, so it mumbles.
3. When the players come back from their puzzles, enter the keyword `FOREST`. A chime plays, and the game goes to
   the island map.

Every keyword plays the chime as its stage finishes. So does **Complete challenge** where it finishes a stage (the
reindeer-icorns, and the spell).

## The island map

Elevator music fades in after a moment, once the stage's chimes are over. Each finished place has a green coin with a check mark over it. While a player stands on the
next place, it lights up, its name shows, and a chime plays; **Player on the next place** does the same if the camera
misses them.

- **Go to FOREST** (or BEACH, CAVES, MOUNTAIN, WATERFALL) when the host says where you're going. The music fades, a
  magic sound plays, the players dissolve into static, and after about 4 s the game goes there. Only the next place
  opens: the others are locked or done. The menu's **Go to scene** works too, but goes at once, without the magic.
- Each place starts with the players appearing out of static, with a magic sound and a few stars.
- The creatures, apart from the spiders and the finale's dancers, step aside when a player stands in front of them, so they stay in view. Nothing
  needs doing.

## Forest: the puppy-corns

Puppy 1 speaks; puppies 2 and 3 are pictures.

1. **Speak: puppy 1**; **Pause speaking**, **Resume speaking**, as for the reindeer-icorns.
2. Enter `BEACH` when the players come back. The game returns to the map.

## Beach: the dungbeetle-corn

It rains here from the start.

1. **Speak**; **Pause speaking**, **Resume speaking**.
2. Enter `CAVES`. Back to the map.

## Caves: the spidey-corns

Smoke drifts along the floor. The spidey-corns hang out of sight.

1. **Bring them in**: they drop down on their threads, one after another with a boing, the guide first, in the middle.
2. **Speak: the guide** to introduce the puzzles.
3. **Speak: Avery's spider**, **Eden's spider**, **Ernie's spider** and **the twins' spider**, in turn.
4. Enter `MOUNTAIN`. Back to the map.

## Mountain: the dino-corns

1. **Speak: cyan dino, red stripes**, **cyan dino** and **yellow dino**, in turn, as the players come to each.
   Only the cyan dino has a recording yet; the other two mumble.
2. Enter `WATERFALL` once they've opened the green box. Back to the map.

## Waterfall: the kitty-corn

1. **Speak: to the well!** and **Speak: dominoes** when the host needs each; **Pause speaking**, **Resume speaking**.
2. **Ready for the spell** (or **Complete challenge**) once the players have the spell and are back at the start. The
   game goes to the spell.

## The spell

The ledge, in a storm, with no stars.

1. **Show the spell** when the players are ready to chant: its six lines glow into the sky, letter by letter, over
   about 10 s.
2. **Cast the spell** as the players finish chanting. The spell dissipates, the ground rumbles and shakes (14 s), the
   storm clears, and the stars come back, faster and faster. Once the last star is back, the closing music
   plays, fireworks go off, the sky turns blue, and magic dust falls on the players. One of each
   creature comes in from the sides to dance in a line at the back of the ledge, and dances away when the music ends.
   About 25 s into the music, ten nyan cats cross the sky over about 30 s, left to right, each with a swoosh. Snow starts
   to fall 5 s after the first.
3. **Reset the storm** puts the storm back, with no stars and no spell, to cast it again. It stops the music, which
   sends the dancers away, and clears the nyan cats.
4. **Complete challenge** to finish: _Thanks for playing!_ over the title picture, to the elevator music.

## If something goes wrong

- **Go to scene** in the menu jumps to any scene that's open; it asks first. To test a scene that's still locked, tick
  **Allow locked scenes** under it first.
- **Reset** in the menu starts the scene on screen again from the beginning.
- Sounds stop when their scene closes.
