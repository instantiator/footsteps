# Documentation

Built as HTML and served locally by `./start-static.sh` at <http://localhost:4173/docs/>, with the API reference under `/tsdoc/`.

- [Developer overview](dev-overview.md): running locally, schemas, and validating game data.
- [Playing a game](game-play.md): routes, the home page, the landing page, permissions, saved progress, and keep-awake.
- [Deployment](deployment.md): deployment details.
- [Tutorials](tutorials/index.md): building games and scenes, step by step, with sample elements and the scene
  renderer.
- [Game data](game-data.md): how a game's data, scenes, resources, and templates fit together.
- [Rules](rules.md): every trigger and action a scene's rules can use, with links to the detail.
- [Writing a 2.5D template scene](templating.2.5D.md): a template scene in game data, its stylesheets and rules, and every
  class and attribute of its elements.
- [Positions, sizes and units](positions-sizes-units.md): how a 2.5D scene measures positions and sizes, and the classes and attributes of its elements.
- [Game repository data](game-repository-data.md): the repository file that holds games, and where it's loaded from.
- [Special effects](special-effects.md): effects, animations and rewards, and the coordinate system for positions and distances.
- [Weather](weather.md): dark, rain, snow, fog of war, smoke, lightning and sparks in a scene, and the photosensitivity flag.
- [Videos](videos.md): cut-scenes and videos in scenes, video triggers and actions, downloading resources ahead of
  time, scene transitions, and making videos with transparent backgrounds.
- [Player tracking](player-tracking.md): how players are followed and numbered, what can happen to them, and how they are restored.
- [How filtrex works](filtrex.md): the expression language used by scene rules, and why it is safe.
- [Configuration](configuration.md): app settings, the `.env` files, and URL query parameters.
- [Camera mode](camera-mode.md): what camera mode is, planning the space and calibrating the floor, and how the camera view is layered into the game.
- [Model benchmarks](model-benchmarks.md): how fast each vision model runs, and what it finds, run by run.
- [Known webcams](webcams.md): the webcams and configurations the setup planner and landing page know, generated from `src/components/camera/Webcams.ts`.
- [Manual testing](testing/manual-testing.md): camera checks with a real webcam, and how to run the browser suite.
- Camera session 1 ([instructions](testing/sessions/2026-11-23-camera-session-1.instructions.md),
  [report](testing/sessions/2026-11-23-camera-session-1.report.md)): detection on a real camera, with recordings and
  findings (003.00.03 stage 6).
- Camera session 2 ([instructions](testing/sessions/2026-11-28-camera-session-2.instructions.md),
  [report](testing/sessions/2026-11-28-camera-session-2.report.md)): session 1's fixes and
  the person-sized scenes on a real camera (003.00.03 stage 11).
- [API reference](/tsdoc/){target="_blank"}: generated from the TSDoc comments in `src/` by `npm run docs:api`, and rendered as HTML by TypeDoc.
- [Code formatting](code-formatting.md): prettier and ESLint setup, and editor integration.
- [Outstanding issues](outstanding-issues.md): deferred work and when to act on it.
- Unicornica blackout ([host script](games/unicornica/host-script.md),
  [operator script](games/unicornica/operator-script.md)): drafts for running the game, by the host who talks to the
  players and the operator who works the HUD.

## ADRs

- [0001 Replace vite-react-ssg with React Router framework mode](ADRs/0001-replace-vite-react-ssg-with-react-router-framework-mode.md)
- [0002 Camera interactions](ADRs/0002-camera-interactions.md)
- [0003 Save game progress in local storage](ADRs/0003-save-progress-in-local-storage.md)
- [0004 Vision optimisations](ADRs/0004-vision-optimisations.md)
- [0005 Vision models](ADRs/0005-vision-models.md)
- [0006 Display rules and state](ADRs/0006-display-rules-and-state.md)
- [0007 Camera flicker](ADRs/0007-camera-flicker.md)
- [0008 Jump detection](ADRs/0008-jump-detection.md)
- [0009 Reset displays and rule effects](ADRs/0009-reset-displays-and-rule-effects.md)
- [0010 Tracking players from behind](ADRs/0010-player-tracking-from-behind.md)
- [0011 Effects and player state](ADRs/0011-effects-and-player-state.md)
- [0012 Action runs and spawning](ADRs/0012-action-runs-and-spawning.md)
- [0013 QR code detection](ADRs/0013-qr-code-detection.md)
- [0014 Weather effects](ADRs/0014-weather-effects.md)
