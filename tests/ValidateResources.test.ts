import { describe, expect, it } from "vitest";
import { checkGame, resolveTargetOnDisk, type CheckOptions, type UrlRequest } from "../scripts/resource-checks.ts";
import { checkRepository } from "../scripts/repository-checks.ts";
import type { GameData, GameResourceDefinitions } from "../src/entities/data/GameData";
import type { GameSceneComponentData, GameOverviewScene } from "../src/entities/data/scenes/GameSceneData";
import type { GameSceneTemplateComponentData } from "../src/entities/data/scenes/GameSceneTemplateComponentData";
import type { GameRepository } from "../src/entities/GameRepository";

const SITE_ROOT = "/site";
const REPO_ROOT = "/repo";

/** A URL request that always succeeds. */
const OK: UrlRequest = async () => ({ ok: true, status: 200, statusText: "OK" });

interface FakeOptions extends CheckOptions {
  /** Every URL the checks asked for, in order. */
  requested: string[];
}

/** Check options backed by a list of existing files and a stubbed URL request. */
const optionsWith = (files: string[] = [], request: UrlRequest = OK, skipUrls = false): FakeOptions => {
  const requested: string[] = [];
  return {
    siteRoot: SITE_ROOT,
    repositoryRoot: REPO_ROOT,
    skipUrls,
    fileExists: async (path) => files.includes(path),
    request: async (url) => {
      requested.push(url);
      return request(url);
    },
    requested,
  };
};

/** A game with no scenes or stages unless the test supplies them. */
const gameWith = (data: Partial<GameData>): GameData => ({
  title: "Test game",
  description: "A game for tests.",
  scenes: [],
  stages: [],
  gameContainerStyle: {},
  ...data,
});

/** An overview scene wrapping a component. */
const sceneWith = (component: GameSceneComponentData): GameOverviewScene => ({
  purpose: "game-overview-title",
  component,
});

/** A template scene with the given interaction template source. */
const templateScene = (interaction: GameSceneTemplateComponentData["interactionTemplate"]): GameOverviewScene =>
  sceneWith({ type: "template", data: {}, interactionTemplate: interaction });

describe("resolveTargetOnDisk", () => {
  it("resolves local targets against the site root and relative ones against the repository root", () => {
    const roots = { siteRoot: SITE_ROOT, repositoryRoot: REPO_ROOT };
    expect(resolveTargetOnDisk("local", "games/a.png", roots)).toEqual({ path: "/site/games/a.png" });
    expect(resolveTargetOnDisk("relative", "games/a.png", roots)).toEqual({ path: "/repo/games/a.png" });
  });

  it("rejects empty, absolute and URL targets, and any that escape their root", () => {
    const roots = { siteRoot: SITE_ROOT, repositoryRoot: REPO_ROOT };
    for (const target of [
      "",
      "/etc/passwd",
      "../outside.png",
      "games/../../outside.png",
      "https://example.com/a.png",
    ]) {
      expect(resolveTargetOnDisk("local", target, roots)).toHaveProperty("problem");
    }
    expect(resolveTargetOnDisk("local", "../outside.png", roots)).toEqual({
      problem: "target resolves outside the site root: ../outside.png",
    });
  });
});

describe("checkGame", () => {
  it("passes when every resource file and template is where the data says", async () => {
    const game = gameWith({
      resources: {
        local: { type: "local", target: "games/local.png" },
        relative: { type: "relative", target: "games/relative.png" },
      },
      scenes: [templateScene({ sourceType: "relative", templateSource: "views/overview.html" })],
    });

    const result = await checkGame(
      game,
      optionsWith(["/site/games/local.png", "/repo/games/relative.png", "/repo/views/overview.html"]),
    );

    expect(result).toEqual({ problems: [], warnings: [], checked: { files: 3, urls: 0, names: 0 } });
  });

  it("reports a missing file with the field's path and resolved location", async () => {
    const game = gameWith({ resources: { missing: { type: "local", target: "games/missing.png" } } });

    const result = await checkGame(game, optionsWith());

    expect(result.problems).toEqual([
      { path: "resources.missing.target", message: "file not found: /site/games/missing.png" },
    ]);
  });

  it("reports a target that resolves outside its root", async () => {
    const game = gameWith({ resources: { outside: { type: "relative", target: "../outside.png" } } });

    const result = await checkGame(game, optionsWith());

    expect(result.problems).toEqual([
      {
        path: "resources.outside.target",
        message: "target resolves outside the repository root: ../outside.png",
      },
    ]);
  });

  it("ignores embedded templates and reports a template source that is missing", async () => {
    const embedded = gameWith({
      scenes: [templateScene({ sourceType: "embedded", content: "<p>hello</p>" })],
    });
    expect((await checkGame(embedded, optionsWith())).checked.files).toBe(0);

    const noSource = gameWith({ scenes: [templateScene({ sourceType: "local" })] });
    expect((await checkGame(noSource, optionsWith())).problems).toEqual([
      { path: "scenes[0].component.interactionTemplate.templateSource", message: "templateSource is missing" },
    ]);
  });

  it("checks scenes inside stages and challenges", async () => {
    const game = gameWith({
      stages: [
        {
          id: "stage-1",
          challenges: [
            {
              id: "challenge-1",
              solution: { answers: ["custard"] },
              scenes: [
                {
                  purpose: "challenge-in-progress",
                  component: {
                    type: "template",
                    data: {},
                    interactionTemplate: { sourceType: "relative", templateSource: "views/challenge.html" },
                  },
                },
              ],
            },
          ],
        },
      ],
    });

    const result = await checkGame(game, optionsWith(["/repo/views/challenge.html"]));

    expect(result.problems).toEqual([]);
    expect(result.checked.files).toBe(1);
  });
});

describe("URL targets", () => {
  const urlGame = gameWith({ resources: { font: { type: "url", target: "https://example.com/font.css" } } });

  it("passes a URL that responds, and returns to it once", async () => {
    const options = optionsWith();
    const result = await checkGame(urlGame, options);

    expect(result).toEqual({ problems: [], warnings: [], checked: { files: 0, urls: 1, names: 0 } });
    expect(options.requested).toEqual(["https://example.com/font.css"]);
  });

  it("fails on an error status, and only warns on a host it can't reach, which may just be offline", async () => {
    const notFound = await checkGame(
      urlGame,
      optionsWith([], async () => ({ ok: false, status: 404, statusText: "Not Found" })),
    );
    expect(notFound.problems).toEqual([
      { path: "resources.font.target", message: "https://example.com/font.css returned 404 Not Found" },
    ]);

    const unreachable = await checkGame(
      urlGame,
      optionsWith([], async () => {
        throw new Error("ECONNREFUSED");
      }),
    );
    expect(unreachable.problems).toEqual([]);
    expect(unreachable.warnings).toEqual([
      {
        path: "resources.font.target",
        message: "https://example.com/font.css could not be reached (ECONNREFUSED); the game loads it at play time",
      },
    ]);
  });

  it("rejects targets that are not absolute http(s) URLs, without requesting them", async () => {
    const options = optionsWith();
    const game = gameWith({
      resources: {
        file: { type: "url", target: "file:///etc/passwd" },
        relative: { type: "url", target: "font.css" },
      },
    });

    const result = await checkGame(game, options);

    expect(result.problems.map((problem) => problem.message)).toEqual([
      "target must use http or https: file:///etc/passwd",
      "target is not an absolute URL: font.css",
    ]);
    expect(options.requested).toEqual([]);
  });

  it("checks only the URL's form when URL checks are skipped", async () => {
    const options = optionsWith([], OK, true);
    const result = await checkGame(urlGame, options);

    expect(result.problems).toEqual([]);
    expect(result.checked.urls).toBe(1);
    expect(options.requested).toEqual([]);
  });

  it("requests a URL shared by several references only once", async () => {
    const options = optionsWith();
    const game = gameWith({
      resources: {
        one: { type: "url", target: "https://example.com/font.css" },
        two: { type: "url", target: "https://example.com/font.css" },
      },
    });

    const result = await checkGame(game, options);

    expect(result.checked.urls).toBe(2);
    expect(options.requested).toEqual(["https://example.com/font.css"]);
  });
});

describe("resource names", () => {
  const resources: GameResourceDefinitions = { known: { type: "local", target: "games/known.png" } };

  it("accepts names that are defined", async () => {
    const game = gameWith({
      resources,
      stylesheets: ["known"],
      tileGraphic: "known",
      sounds: { openingMusicResource: "known" },
      scenes: [
        sceneWith({
          type: "dialog",
          data: {},
          imageResource: "known",
          contents: [
            {
              media: {
                type: "audio",
                resource: "known",
                stillImageResource: "known",
                motionImageResource: "known",
              },
            },
          ],
        }),
      ],
    });

    const result = await checkGame(game, optionsWith(["/site/games/known.png"]));

    expect(result.problems).toEqual([]);
    expect(result.checked.names).toBe(7);
  });

  it("reports every undefined name with its field's path", async () => {
    const game = gameWith({
      resources,
      stylesheets: ["known", "missing-sheet"],
      tileGraphic: "missing-tile",
      sounds: { openingMusicResource: "missing-music" },
      scenes: [
        sceneWith({
          type: "dialog",
          data: {},
          imageResource: "missing-image",
          contents: [
            {
              media: {
                type: "audio",
                resource: "missing-audio",
                stillImageResource: "missing-still",
                motionImageResource: "known",
              },
            },
          ],
        }),
      ],
    });

    const result = await checkGame(game, optionsWith(["/site/games/known.png"]));

    expect(result.problems.map((problem) => problem.path).sort()).toEqual(
      [
        "scenes[0].component.contents[0].media.resource",
        "scenes[0].component.contents[0].media.stillImageResource",
        "scenes[0].component.imageResource",
        "sounds.openingMusicResource",
        "stylesheets[1]",
        "tileGraphic",
      ].sort(),
    );
    expect(result.problems.map((problem) => problem.message)).toContain('refers to undefined resource "missing-audio"');
  });

  it("checks the pictures in the game guide and the setup guide", async () => {
    const guide = (image: string) => ({
      image,
      steps: [{ type: "player-activity" as const, title: "Find it", images: [image] }],
    });
    const game = gameWith({
      resources,
      stages: [
        {
          id: "s",
          gameGuideData: guide("known"),
          challenges: [{ id: "c", scenes: [], solution: { answers: [] }, gameGuideData: guide("missing-guide") }],
        },
      ],
      setupGuide: [{ location: "Kitchen", title: "Hide it", images: ["known", "missing-setup"] }],
    });

    const result = await checkGame(game, optionsWith(["/site/games/known.png"]));

    expect(result.problems.map((problem) => problem.path)).toEqual([
      "stages[0].challenges[0].gameGuideData.image",
      "stages[0].challenges[0].gameGuideData.steps[0].images[0]",
      "setupGuide[0].images[1]",
    ]);
  });

  it("checks the feet's image in the game's avatar settings, a scene's and a reset scene's", async () => {
    const feet = (imageResource: string) => ({ feet: { imageResource } });
    const scene: GameOverviewScene = {
      ...templateScene(undefined),
      avatar: feet("known"),
      resetScene: { component: { type: "template", data: {} }, avatar: feet("missing-reset") },
    };
    const game = gameWith({ resources, modules: { avatar: feet("missing-game") }, scenes: [scene] });

    const result = await checkGame(game, optionsWith(["/site/games/known.png"]));

    expect(result.problems.map((problem) => problem.path)).toEqual([
      "modules.avatar.feet.imageResource",
      "scenes[0].resetScene.avatar.feet.imageResource",
    ]);
    expect(result.checked.names).toBe(3);
  });

  it("checks the names a scene and its reset scene list to download", async () => {
    const scene: GameOverviewScene = {
      ...templateScene(undefined),
      requiredResources: ["known", "missing-required"],
      resetScene: { component: { type: "template", data: {} }, cachedResources: ["missing-cached"] },
    };

    const result = await checkGame(gameWith({ resources, scenes: [scene] }), optionsWith(["/site/games/known.png"]));

    expect(result.problems.map((problem) => problem.path)).toEqual([
      "scenes[0].requiredResources[1]",
      "scenes[0].resetScene.cachedResources[0]",
    ]);
  });
});

describe("checksums", () => {
  const withSha = (sha256: string) =>
    gameWith({ resources: { film: { type: "local", target: "games/film.mp4", sha256 } } });
  const hashing = { ...optionsWith(["/site/games/film.mp4"]), hashFile: async () => "abc" };

  it("passes a file whose contents match its sha256, and fails one that doesn't, saying how to fix it", async () => {
    expect((await checkGame(withSha("abc"), hashing)).problems).toEqual([]);
    expect((await checkGame(withSha("def"), hashing)).problems).toEqual([
      {
        path: "resources.film.target",
        message: "sha256 doesn't match /site/games/film.mp4: run npm run checksums",
      },
    ]);
  });

  it("reports a missing file rather than its checksum, and skips checksums without a hasher", async () => {
    const missing = { ...optionsWith([]), hashFile: async () => "abc" };
    expect((await checkGame(withSha("def"), missing)).problems[0].message).toMatch(/^file not found/);
    expect((await checkGame(withSha("def"), optionsWith(["/site/games/film.mp4"]))).problems).toEqual([]);
  });
});

describe("checkRepository", () => {
  it("checks every game and prefixes each path with its game id", async () => {
    const repository: GameRepository = {
      games: {
        one: gameWith({ resources: { missing: { type: "local", target: "games/missing.png" } } }),
        two: gameWith({ resources: { present: { type: "local", target: "games/present.png" } } }),
      },
    };

    const result = await checkRepository(repository, optionsWith(["/site/games/present.png"]));

    expect(result.problems).toEqual([
      { path: "games.one.resources.missing.target", message: "file not found: /site/games/missing.png" },
    ]);
    expect(result.checked.files).toBe(2);
  });

  describe("with referenced games", () => {
    const reference = (target: string) => ({ type: "relative" as const, target });

    it("checks a relative reference's game, resolving its own relative targets beside its file", async () => {
      const game = gameWith({
        resources: {
          beside: { type: "relative", target: "one/pic.png" },
          missing: { type: "relative", target: "one/missing.png" },
        },
      });
      const options = {
        ...optionsWith(["/repo/games/one.json", "/repo/games/one/pic.png"]),
        loadGame: async () => game,
      };

      const result = await checkRepository({ games: { one: reference("games/one.json") } }, options);

      expect(result.problems).toEqual([
        {
          path: "games.one (games/one.json).resources.missing.target",
          message: "file not found: /repo/games/one/missing.png",
        },
      ]);
      expect(result.checked.files).toBe(3);
    });

    it("fails a reference to a file that isn't there", async () => {
      const result = await checkRepository({ games: { one: reference("games/one.json") } }, optionsWith());
      expect(result.problems).toEqual([{ path: "games.one.target", message: "file not found: /repo/games/one.json" }]);
    });

    it("fails a referenced file that can't be read as a game, saying why", async () => {
      const options = { ...optionsWith(["/repo/games/one.json"]), loadGame: async () => "invalid: no stages" };
      const result = await checkRepository({ games: { one: reference("games/one.json") } }, options);
      expect(result.problems).toEqual([
        { path: "games.one.target", message: "/repo/games/one.json: invalid: no stages" },
      ]);
    });

    it("reports a referenced game's whole-game problems at the game", async () => {
      const options = {
        ...optionsWith(["/repo/games/one.json"]),
        loadGame: async () => gameWith({}),
        gameProblems: () => ["won't load: broken rule"],
      };
      const result = await checkRepository({ games: { one: reference("games/one.json") } }, options);
      expect(result.problems).toEqual([{ path: "games.one (games/one.json)", message: "won't load: broken rule" }]);
    });

    describe("by url", () => {
      const url = { one: { type: "url" as const, target: "https://example.com/games/one.json" } };

      it("only checks that it answers, and not at all when URL checks are skipped", async () => {
        const options = optionsWith([], OK, true);
        expect((await checkRepository({ games: url }, options)).problems).toEqual([]);
        expect(options.requested).toEqual([]);

        const checked = optionsWith();
        expect((await checkRepository({ games: url }, checked)).problems).toEqual([]);
        expect(checked.requested).toEqual(["https://example.com/games/one.json"]);
      });

      it("fails one that answers with an error, and warns of one that can't be reached", async () => {
        const failing = optionsWith([], async () => ({ ok: false, status: 404, statusText: "Not Found" }));
        expect((await checkRepository({ games: url }, failing)).problems).toEqual([
          { path: "games.one.target", message: "https://example.com/games/one.json returned 404 Not Found" },
        ]);

        const offline = optionsWith([], async () => Promise.reject(new Error("offline")));
        const result = await checkRepository({ games: url }, offline);
        expect(result.problems).toEqual([]);
        expect(result.warnings).toEqual([
          { path: "games.one.target", message: expect.stringContaining("could not be reached (offline)") },
        ]);
      });
    });
  });

  it("requests a URL shared by two games only once", async () => {
    const font = { type: "url" as const, target: "https://example.com/font.css" };
    const repository: GameRepository = {
      games: { one: gameWith({ resources: { font } }), two: gameWith({ resources: { font } }) },
    };
    const options = optionsWith();

    const result = await checkRepository(repository, options);

    expect(result.checked.urls).toBe(2);
    expect(options.requested).toEqual(["https://example.com/font.css"]);
  });
});

describe("template text", () => {
  const embedded = (content: string) => ({ sourceType: "embedded" as const, content });
  const FLOOR_ITEM = '<div data-floor-y="80"></div>';

  it("fails an embedded template using data-depth, naming data-floor-y", async () => {
    const result = await checkGame(
      gameWith({ scenes: [templateScene(embedded('<p data-depth="40"></p>'))] }),
      optionsWith(),
    );
    expect(result.problems).toEqual([
      { path: "scenes[0].component.interactionTemplate", message: expect.stringContaining("data-floor-y") },
    ]);
  });

  it("reads a template's file to check it, when it can", async () => {
    const game = gameWith({ scenes: [templateScene({ sourceType: "relative", templateSource: "views/a.html" })] });
    const options = { ...optionsWith(["/repo/views/a.html"]), readText: async () => '<p data-depth="40"></p>' };
    const result = await checkGame(game, options);
    expect(result.problems.map(({ path }) => path)).toEqual(["scenes[0].component.interactionTemplate.templateSource"]);
  });

  it("checks each template for its own layer, at a path naming the layer", async () => {
    const component = { type: "template" as const, data: {}, overlayTemplate: embedded(FLOOR_ITEM) };
    const game = gameWith({ modules: { scene: "2.5D" }, scenes: [sceneWith(component)] });
    const result = await checkGame(game, optionsWith());
    expect(result.problems).toEqual([
      {
        path: "scenes[0].component.overlayTemplate",
        message: expect.stringContaining("move it to interactionTemplate"),
      },
    ]);
  });

  it("warns of floor items in a scene that never shows in 2.5D, without failing", async () => {
    const result = await checkGame(gameWith({ scenes: [templateScene(embedded(FLOOR_ITEM))] }), optionsWith());
    expect(result.problems).toEqual([]);
    expect(result.warnings).toEqual([
      { path: "scenes[0].component.interactionTemplate", message: expect.stringContaining("never shows in 2.5D") },
    ]);
  });

  it("checks a named reset scene's templates, counting its own 2.5D, and reports a name the game lacks", async () => {
    const reset = { scene: "2.5D" as const, component: templateScene(embedded(FLOOR_ITEM)).component };
    const scene = { ...templateScene(embedded("<p></p>")), resetScene: "start" };
    const result = await checkGame(gameWith({ scenes: [scene], resetScenes: { start: reset } }), optionsWith());
    expect(result.warnings).toEqual([]);
    const missing = await checkGame(gameWith({ scenes: [{ ...scene, resetScene: "nope" }] }), optionsWith());
    expect(missing.problems).toEqual([{ path: expect.any(String), message: expect.stringContaining('"nope"') }]);
  });

  it.each([
    '<div class="sky horizon-background"></div>',
    "<div class='rear-wall'></div>",
    '<div data-floor-area="0 0 50 50"></div>',
    '<div class="fence" data-wall-distance="10"></div>',
    "<div data-fill-height></div>",
  ])("warns of floor surfaces in a scene that never shows in 2.5D: %s", async (content) => {
    const result = await checkGame(gameWith({ scenes: [templateScene(embedded(content))] }), optionsWith());
    expect(result.problems).toEqual([]);
    expect(result.warnings).toEqual([
      { path: "scenes[0].component.interactionTemplate", message: expect.stringContaining("floor surfaces") },
    ]);
  });

  it("takes floor surfaces in a 2.5D scene, and doesn't mistake a class that only contains a surface's name", async () => {
    const wall = '<div class="rear-wall"></div>';
    const inGame = gameWith({ modules: { scene: "2.5D" }, scenes: [templateScene(embedded(wall))] });
    expect((await checkGame(inGame, optionsWith())).warnings).toEqual([]);
    const lookalike = gameWith({ scenes: [templateScene(embedded('<div class="my-rear-wall-x"></div>'))] });
    expect((await checkGame(lookalike, optionsWith())).warnings).toEqual([]);
  });

  /** The warnings a 2.5D game's template gives. */
  const warningsIn25D = async (content: string) =>
    (
      await checkGame(
        gameWith({ modules: { scene: "2.5D" }, scenes: [templateScene(embedded(content))] }),
        optionsWith(),
      )
    ).warnings;

  it.each([
    ['<div class="left-wall" data-fill-width></div>', "data-fill-width"],
    ['<div class="rear-wall" data-fill-edge="near"></div>', "data-fill-edge"],
    ['<div class="rear-wall" data-floor-depth="5"></div>', "data-floor-depth"],
    ['<div class="horizon-background" data-fill-height></div>', "data-fill-height"],
  ])("warns of a surface attribute on an element it does nothing for: %s", async (content, name) => {
    expect(await warningsIn25D(content)).toEqual([
      { path: "scenes[0].component.interactionTemplate", message: expect.stringContaining(`${name} does nothing`) },
    ]);
  });

  it("takes each surface attribute on an element it shapes", async () => {
    const content = `<div class="rear-background hills" data-fill-height data-fill-width></div>
      <div class='left-wall' data-fill-height data-fill-edge="near"></div>
      <div class="floor-background" data-floor-depth="5"></div>
      <div class="note" data-fill-heights="no"></div>`;
    expect(await warningsIn25D(content)).toEqual([]);
  });

  it("takes floor items in a 2.5D scene, and in a stage's scene that a 2.5D challenge shows with", async () => {
    const inGame = gameWith({ modules: { scene: "2.5D" }, scenes: [templateScene(embedded(FLOOR_ITEM))] });
    expect((await checkGame(inGame, optionsWith())).warnings).toEqual([]);

    const challengeScene = {
      ...templateScene(embedded("")),
      purpose: "challenge-in-progress" as const,
      scene: "2.5D" as const,
    };
    const stageScene = { ...templateScene(embedded(FLOOR_ITEM)), purpose: "shared" as const };
    const inStage = gameWith({
      stages: [
        {
          id: "s",
          scenes: [stageScene],
          challenges: [{ id: "c", solution: { answers: [] }, scenes: [challengeScene] }],
        },
      ],
    });
    expect((await checkGame(inStage, optionsWith())).warnings).toEqual([]);
  });
});

describe("audio formats", () => {
  it("warns about audio some browsers can't play, and passes audio they all play", async () => {
    const game = gameWith({
      resources: {
        vorbis: { type: "local", target: "games/talk.OGG" },
        opus: { type: "url", target: "https://example.com/talk.opus?v=2" },
        ...Object.fromEntries(
          ["mp3", "m4a", "wav", "flac"].map((format) => [format, { type: "local", target: `games/talk.${format}` }]),
        ),
      },
    });
    const files = ["ogg", "mp3", "m4a", "wav", "flac"].map((format) => `/site/games/talk.${format}`);

    const result = await checkGame(game, optionsWith([...files, "/site/games/talk.OGG"], OK, true));

    expect(result.problems).toEqual([]);
    expect(result.warnings).toEqual(
      ["vorbis", "opus"].map((name) => ({
        path: `resources.${name}.target`,
        message: expect.stringMatching(/^some browsers can't play \.(ogg|opus) audio: use mp3, m4a/),
      })),
    );
  });
});
