# Videos

How a game plays video: cut-scenes that fill the screen, and videos placed in a scene like any other element, driven by rules. It also covers how a game downloads its resources ahead of time, how one scene gives way to the next, and how to make a video with a transparent background. The rules demo's Videos stage has a worked example of each (`public/games/rules-demo/videos/`).

## Including video in a scene

A video is a `<video>` element in a scene's template, given its file through a [resource](game-data.md#resources):

```html
<video id="viewscreen" muted playsinline src="{{resources.video-screen}}"></video>
```

- **Give it an `id`.** Rules and templates find it by its id, and a re-render keeps the same element (and its place in the video) only while its id stays the same. Changing its `id` or its `<source>` children restarts it.
- **Give it a size**, in CSS. A video has no size of its own until it loads, and floor placement measures the element, so a video that changes size as it loads jumps. Use `object-fit` to fit the picture into the box.
- **Leave controls off.** Players can't use them; debug mode (`?debug=true`, or the HUD's switch) shows every video's controls anyway, so you can watch and scrub it. The validator warns of a video with `controls`.
- **Make it `muted` to play by itself.** Browsers only play a video with sound once the page has been clicked, which the landing page's Play button counts as. A video that won't play is reported in the console, and the action waiting on it ends.
- Videos load fully as the scene shows (`preload="auto"`), unless the template says otherwise.

### Simple properties

Three attributes cover most videos without any rules:

| Attribute                    | Does                                                                                                       |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `data-video-delay`           | Plays the video this many milliseconds after it loads. Leave out `autoplay` when you use it.               |
| `data-video-start`           | Starts the video this many seconds in. Default: `0`.                                                       |
| `data-video-completes-scene` | Completes the challenge when the video ends; on a reset scene, finishes the reset. Other scenes ignore it. |

A video with `autoplay` and none of these plays as it would in any web page.

### In a 2.5D scene

A video is an element like any other, so it can be put on a wall or stood on the floor ([game data](game-data.md#floor-placed-items), [positions, sizes and units](positions-sizes-units.md)):

- **On a wall:** put it inside the wall (`rear-wall` and so on), sized in `%` or `var(--floor-unit)`. The wall's perspective carries it.
- **On the floor:** give it `data-floor-y` (and `data-floor-x`, `data-floor-player-sized`, `data-floor-rotate` as for any item).

**Depth.** Players pass in front of and behind a floor-placed video in a scene's **interaction template**, as for any floor item: that layer sorts everything in it among the players by depth. A video in a background template is always behind them, and one in an overlay template in front. Don't wrap a floor-placed video in an element with its own `transform`, as nothing between the interaction layer and its items may form a stacking context (the validator and the game both say so). Safari can flicker drawing a video in 3D perspective: check it there.

## Cut-scenes

A cut-scene is a scene whose template is a video filling the screen. Use a 2D scene (`"scene": "2D"`):

- **Without the camera:** `"avatar": { "mode": "mouse" }`. Players watch.
- **With the camera:** `"avatar": { "mode": "camera", "fallback": "mouse" }`. Players are drawn over the video and can wander around while it plays; rules can watch them as usual.

```json
{
  "purpose": "challenge-in-progress",
  "scene": "2D",
  "avatar": { "mode": "mouse" },
  "requiredResources": ["video-cutscene"],
  "component": {
    "type": "template",
    "data": {},
    "interactionTemplate": { "sourceType": "local", "templateSource": "games/my-game/cutscene.html" }
  }
}
```

```html
<video
  id="cutscene"
  class="fill"
  muted
  playsinline
  data-video-delay="0"
  data-video-completes-scene
  src="{{resources.video-cutscene}}"
></video>
```

## Video state, for rules and templates

Each video on screen with an `id` has its state in `game.videos.<id>`, updated a few times a second while it plays:

| Field      | Is                                                       |
| ---------- | -------------------------------------------------------- |
| `time`     | Where it has got to, in seconds, to a tenth.             |
| `duration` | Its length in seconds, once known.                       |
| `playing`  | Whether it is playing.                                   |
| `ended`    | Whether it has played to its end (until it plays again). |
| `loaded`   | Whether its length and first frame have loaded.          |

So "before", "after" and "finished" are ordinary [`when` rules](game-data.md#rules):

```json
[
  { "on": { "when": "game.videos.intro.time >= 12" }, "do": [{ "set": { "showMap": "true" } }] },
  { "on": { "when": "game.videos.npc.ended", "forMs": 3000 }, "do": [{ "play": "#npc", "from": 0 }] }
]
```

A `when` rule fires as its expression becomes true. As state updates only a few times a second, use the `passes` trigger for a moment that matters.

### Triggers

| Trigger                                 | Fires                                                                                                                                                                                                           |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{ "video": "#intro", "passes": 12.5 }` | Each time the video goes from before 12.5 s to at or after it: as it plays, or as it jumps forward (unless a `seek` skips its passes). Checked every frame, in every shown scene. `event.id` is the video's id. |

### Actions

Each takes a CSS selector for the videos in the rule's scene, except `load` and `unload`, which name a resource. `"event"` instead of a selector means the video the rule fired for (it needs an `id`), so one rule can play whichever of several videos a player touched: `{ "on": { "interact": ["click"], "target": "video" }, "do": [{ "play": "event" }] }`.

| Action                                           | Does                                                                                              | Ends                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `{ "play": "#v", "from": 0 }`                    | Plays, from `from` seconds if given, otherwise from where it is.                                  | When it reaches its end, so a `series` waits.  |
| `{ "pause": "#v" }`                              | Pauses.                                                                                           | At once.                                       |
| `{ "resume": "#v" }`                             | Plays on from where it is.                                                                        | When it reaches its end.                       |
| `{ "seek": "#v", "to": 30, "skipPasses": true }` | Moves to `to` seconds, playing or not. With `skipPasses`, points jumped over don't fire `passes`. | At once.                                       |
| `{ "load": "video-npc" }`                        | Downloads a resource into the game's cache, so a later scene has it at once.                      | When it is in (or fails), so a `series` waits. |
| `{ "unload": "video-npc" }`                      | Lets go of a resource held in memory; one kept on disk stays there.                               | At once.                                       |

They take `delayMs` and `name` like other actions, so `actionEnd` rules can follow them.

## Resources and caching

Video files are large, so a game downloads them ahead of time. A scene lists what it uses:

- **`requiredResources`:** the scene doesn't show until these are downloaded; a loading bar shows over the scene before it (after a moment, so a quick read from disk doesn't flash one). A reset scene waits for its parent's, so the parent can follow it at once.
- **`cachedResources`:** downloaded in the background, if it has a checksum (below).

From the moment a game's landing page opens, every resource any scene lists that has a checksum downloads in the background, in scene order. Each scene's resources are given to its templates as blob URLs (`{{resources.name}}` still works), which stay the same while the scene shows, and are let go two scene changes later. A scene change waits until its required resources are in, and goes ahead the moment they are.

**Checksums.** A resource with a `sha256` is kept on disk (in the browser's Cache API) between visits, and downloaded again when its checksum changes. One without is held only in memory: it downloads when a scene that requires it shows, and is let go once no scene on screen lists it, so a later scene downloads it again (usually from the browser's HTTP cache). A cached resource without a checksum isn't downloaded ahead; its scene uses its URL. Run `npm run checksums` after adding or changing a listed file: it writes the checksum of every local or relative resource a scene lists into the file each game is in (its own file in `public/games/`, or the repository for an inline game). The validator fails a checksum that doesn't match its file.

```json
"resources": {
  "video-screen": { "type": "local", "target": "games/my-game/screen.mp4", "sha256": "3f1c0d…" }
}
```

## Scene transitions

How the game moves to a scene is its `transition`: set on the game's `modules`, a stage, or a scene, with a reset scene's over its parent's. The scene being moved to decides, and each key it leaves out comes from the broader setting.

| Key          | Means                                                                                                                                                                                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `type`       | `fade` (the default): to `colour`, then to the new scene. `fade-direct`: straight from one scene to the other. `slide`: the new scene pushes the old one out. `static`: blocks of static in `colour` take over, then clear. `static-direct`: the old scene breaks up into static, showing the new one. |
| `colour`     | The colour `fade` and `static` go through. Default: `white`.                                                                                                                                                                                                                                           |
| `direction`  | The way a `slide` moves: `left` (the default), `right`, `up` or `down`.                                                                                                                                                                                                                                |
| `durationMs` | How long the whole transition takes. Default: `2000`.                                                                                                                                                                                                                                                  |

```json
"modules": { "transition": { "type": "fade", "colour": "black" } }
```

Players who prefer reduced motion get the new scene at once. A change between camera and no camera, or between 2D and 2.5D, reshapes the view instead, as before.

## Video formats and transparency

| Format                           | Transparency        | Plays in                                  |
| -------------------------------- | ------------------- | ----------------------------------------- |
| H.264 MP4                        | None                | Every browser                             |
| WebM VP9 (`yuva420p`)            | Yes                 | Chrome, Edge, Firefox; Safari without it  |
| HEVC with alpha (`hvc1`, `.mov`) | Yes                 | Safari (macOS Catalina, iOS 13 and later) |
| ProRes 4444 (`.mov`)             | Yes                 | Editing only: far too large for the web   |
| PNG or WebP image sequences      | Yes                 | As input to the tools below               |
| Animated GIF                     | On or off per pixel | Every browser, but large and 256 colours  |

Most phone and camera footage has no transparency, and converting it to a format that can hold transparency doesn't add any: the background has to be removed first (below). A transparent video ships as two sources, Safari's first:

```html
<video id="npc" muted playsinline>
  <source src="{{resources.video-npc-hevc}}" type='video/mp4; codecs="hvc1"' />
  <source src="{{resources.video-npc-webm}}" type="video/webm" />
</video>
```

Convert with [ffmpeg](https://ffmpeg.org/) (macOS: `brew install ffmpeg`; Linux: `apt install ffmpeg`; Windows: `winget install ffmpeg`):

```sh
# Trim a clip to a small web MP4: 640 wide, from 12 s, 8 s long
scripts/video-trim.sh in.mov out.mp4 12 8

# A file that already has transparency (eg. ProRes 4444 from an editor) to WebM and HEVC
scripts/video-alpha.sh in.mov out/npc --keep-alpha

# Does a file have transparency? A pix_fmt with an "a" (yuva420p, rgba), or a WebM's alpha_mode of 1
ffprobe -v error -select_streams v:0 -show_entries stream=pix_fmt:stream_tags=alpha_mode in.webm
```

`scripts/unicornica/landing-video.sh planet.png out.mp4` draws Unicornica's landing video frame by frame with
ImageMagick (`brew install imagemagick`), then encodes it with ffmpeg; its constants set the pan and the approach.

ffmpeg can't decode HEVC with alpha, so `--keep-alpha` loses the transparency of a `.mov` that macOS made (ffprobe shows `yuv420p` for it). Keep that file as the Safari source, and make the WebM from its frames: `swift scripts/frames.swift in.mov frames/ 720` exports them as transparent PNGs on macOS. The script's header has the ffmpeg command that encodes them.

## Removing a background

`scripts/video-alpha.sh` makes a transparent video from any file ffmpeg reads, writing `<stem>.webm`, `<stem>.mov` (on macOS only, as only it can encode HEVC with transparency; elsewhere Safari shows the poster) and a `<stem>.webp` poster.

- **Green or blue screen:** `scripts/video-alpha.sh in.mp4 out/npc --key green` keys out the colour with ffmpeg's `chromakey`, the same every time, on every OS. `--key <hex>` keys any flat colour.
- **People:** [Robust Video Matting](https://github.com/PeterL1n/RobustVideoMatting) remembers earlier frames, so its edges are steadier. `--matte rvm` (the default) is quick; the script fetches the model through torch hub (cached in `~/.cache/torch/hub`) and runs it on the CPU. It is GPL-3.0, which applies to the tool, not to videos made with it.
- **Anything else:** `--matte rembg` removes the background frame by frame with [rembg](https://github.com/danielgatis/rembg). For people, add `--model u2net_human_seg`. It works on any subject, but treats each frame alone, so edges can shimmer; it took about 3 minutes for 5 seconds of video on a laptop.
- **Other tools:** [BackgroundRemover](https://github.com/nadermx/backgroundremover) (video in, video out), and hosted or desktop options such as Replicate's RVM, Runway, CapCut or DaVinci Resolve's Magic Mask.

Claude (Opus, Sonnet or Haiku) can read pictures but can't make them, so it can't remove a background itself.

Check the result over a bright colour before using it, eg. with ffmpeg's `overlay` on a magenta background, and credit the source in the game's `credits`, with its licence. A ShareAlike licence applies to your edited clip too.

### Installing rembg and RVM

Both are Python tools. They need Python 3.10 to 3.13, the versions their libraries (onnxruntime, torch) supported at the time of writing, installed in a virtual environment: a folder holding its own Python and packages, so they can't clash with anything else on your computer. Set it up once:

```sh
brew install python@3.13                     # macOS; elsewhere, install 3.13 from python.org
python3.13 -m venv ~/.venvs/video-alpha      # make the virtual environment
source ~/.venvs/video-alpha/bin/activate     # switch this terminal to it
pip install "rembg[cpu,cli]"                 # for --matte rembg (keep the quotes)
pip install torch torchvision av pims tqdm   # for --matte rvm
```

Then, in each new terminal, activate it before running the script:

```sh
source ~/.venvs/video-alpha/bin/activate
scripts/video-alpha.sh in.mp4 out/npc --matte rvm
```

On Windows, activate with `~/.venvs/video-alpha/Scripts/activate` instead. Run `deactivate` to switch the terminal back.

If `pip` fails with "bad interpreter" or "externally-managed-environment", the virtual environment isn't active: run the `source` line again.
