# Unicornica blackout: operator script

A draft. The operator runs _Save Planet Unicornica!_ from the HUD menu (☰), while the host talks to the players from
the [host script](host-script.md). Each scene's manual triggers are in the menu's **Manual trigger** list: pick one,
then **Fire once**. Keywords go in the **Keyword** box. **Complete challenge** finishes the scene on screen.

## Title

1. Wait for the host's welcome.
2. **Start the game**, or a player touches the title. The title music fades out as the game goes straight to the
   distress call: the map doesn't show until the landing is over.

## Landing

### The distress call

The screen is black.

1. **Start call**: the phone shows, ringing, until it's answered.
2. **Answer** when a player swipes: the ringing stops.
3. **Call sound** whenever the host wants the caller to speak: a few seconds of mumbling. Fire it as often as needed;
   it does nothing while the caller is still speaking.
4. **End call**: the screen goes black again.
5. **Complete challenge** once the players have gone to find the spaceship keys.

### The spaceship launch

The view screen shows the view from the front door. A seat's light turns green, with a ding, while a player stands on
its pad, which runs from behind the chair to in front of it, so they can squat there as if seated. If the camera misses
someone, set **Player at seat 1, 2 or 3** on.

1. **Launch** when the players are seated: the ship shakes and roars, the view screen goes to static, then shows the
   take-off (15 s), the journey through space (30 s, to elevator music, with a blinking ship marker crossing from
   Earth to Unicornica) and the landing (15 s), with 2 s of static between them. It ends on the rocky ledge, which
   sets down for 2 s before a bump for touchdown (about a minute and a quarter). The room's lights dim half
   way through the launch, and come back up near the end of the landing.
2. **Reset to before the launch** stops everything, with static on the view screen. **Restart the launch** resets and
   launches again.
3. **Complete challenge** once the players have landed.

### The wizard

1. **Start the wizard** when the players are listening. **Pause the wizard** pauses him; **Start the wizard** carries
   on.
2. When he finishes, he tumbles slowly away (3 s), _dun dun dun_ plays, and the stars pop out by themselves, faster
   and faster (about 10 s).
3. **Restart the wizard** puts him back, paused at the start, and puts every star back.
4. **Complete challenge** once the stars have gone.

### The reindeer-icorns

1. **Bring them in**: the two reindeer-icorns slide in from beyond the sides of the screen.
2. **Speak: reindeer 1** or **Speak: reindeer 2** as the host needs. A speaking reindeer-icorn stops when another
   starts; firing the same one again starts it from the beginning. **Pause speaking** and **Resume speaking** act on
   whoever is speaking.
3. When the players come back from their puzzles, enter the keyword `FOREST`. A chime plays, and the game goes to
   the island map.

Every keyword plays the chime as its stage finishes. So does **Complete challenge** where it finishes a stage (the
reindeer-icorns, and the spell).

## The island map

Elevator music plays. Each finished place has a green coin with a check mark over it. While a player stands on the
next place, it lights up, its name shows, and a chime plays; **Player on the next place** does the same if the camera
misses them.

- **Go to FOREST** (or BEACH, CAVES, MOUNTAIN, WATERFALL) when the host says where you're going. The music fades, a
  magic sound plays, the players dissolve into static, and after about 4 s the game goes there. Only the next place
  opens: the others are locked or done. The menu's **Go to scene** works too, but goes at once, without the magic.
- Each place starts with the players appearing out of static, with a magic sound and a few stars.

## Forest: the puppy-corns

1. **Speak: puppy 1**, **2** or **3**; **Pause speaking**, **Resume speaking**, as for the reindeer-icorns.
2. Enter `BEACH` when the players come back. The game returns to the map.

## Beach: the dungbeetle-corn

It rains here from the start.

1. **Speak**; **Pause speaking**, **Resume speaking**.
2. Enter `CAVES`. Back to the map.

## Caves: the spidey-corns

Smoke drifts along the floor. The spidey-corns hang out of sight.

1. **Bring them in**: they drop down on their threads, one after another.
2. **Speak: Avery's spider**, **Eden's spider**, **Ernie's spider** and **the twins' spider**, in turn.
3. Enter `MOUNTAIN`. Back to the map.

## Mountain: the dino-corns

1. **Speak: red dino**, **yellow dino** and **green dino**, in turn, as the players come to each.
2. Enter `WATERFALL` once they've opened the green box. Back to the map.

## Waterfall: the kitty-corn

1. **Speak**; **Pause speaking**, **Resume speaking**.
2. **Complete challenge** once the players have the spell and are back at the start. The game goes to the spell.

## The spell

The ledge, in a storm, with no stars.

1. **Cast the spell** as the players finish chanting. Over about 15 s: the ground shakes, the music plays, the storm
   clears, the stars come back, a rainbow shoots up, fireworks go off, the sky turns blue, and magic dust falls on the
   players.
2. **Reset the storm** puts the storm back, with no stars, to cast it again.
3. **Complete challenge** to finish: _Planet Unicornica is saved!_

## If something goes wrong

- **Go to scene** in the menu jumps to any scene that's open; it asks first. To test a scene that's still locked, tick
  **Allow locked scenes** under it first.
- **Reset** in the menu starts the scene on screen again from the beginning.
- Sounds stop when their scene closes.
