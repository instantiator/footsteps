import { readFileSync } from "node:fs";
import { Ajv } from "ajv";
import { describe, expect, it } from "vitest";
import { checkRepository } from "../scripts/repository-checks.ts";
import {
  SCENE_RENDERER_GAME_ID,
  STARTER_SCENE,
  parseSceneRules,
  sceneRendererRepository,
  type SceneHtml,
} from "../src/pages/SceneRendererGame";

const schema = JSON.parse(readFileSync("public/schemas/game-repository-schema.json", "utf8"));

describe("sceneRendererRepository", () => {
  const repository = sceneRendererRepository(STARTER_SCENE);

  it("matches the repository schema, so the renderer plays what a real game could", () => {
    const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
    expect(validate(repository), JSON.stringify(validate.errors)).toBe(true);
  });

  it("gives the starter scene no problems or warnings", async () => {
    const result = await checkRepository(repository, {
      siteRoot: "/",
      repositoryRoot: "/",
      skipUrls: true,
      fileExists: async () => true,
      request: async () => ({ ok: true, status: 200, statusText: "OK" }),
    });
    expect([...result.problems, ...result.warnings]).toEqual([]);
  });

  it("builds the scene from each layer's HTML, leaving out a blank layer", () => {
    const component = (html: SceneHtml) => {
      const { scenes } = sceneRendererRepository(html).games[SCENE_RENDERER_GAME_ID];
      return scenes![0].component;
    };
    expect(component(STARTER_SCENE)).toMatchObject({
      backgroundTemplate: { sourceType: "embedded", content: STARTER_SCENE.background },
      interactionTemplate: { sourceType: "embedded", content: STARTER_SCENE.interaction },
      overlayTemplate: { sourceType: "embedded", content: STARTER_SCENE.overlay },
    });
    expect(component({ ...STARTER_SCENE, overlay: " \n" })).toMatchObject({ overlayTemplate: undefined });
  });
});

describe("parseSceneRules", () => {
  it("reads blank as no rules, and a JSON object of rules and starting state as itself", () => {
    expect(parseSceneRules("  ", STARTER_SCENE)).toEqual({});
    const typed = { initialState: { n: 1 }, rules: [{ on: { start: true }, do: [{ set: { n: "2" } }] }] };
    expect(parseSceneRules(JSON.stringify(typed), STARTER_SCENE)).toEqual(typed);
  });

  it("says what is wrong with text that isn't JSON, isn't the right shape, or doesn't compile", () => {
    expect(parseSceneRules("{ nope", STARTER_SCENE)).toMatch(/^Not JSON/);
    expect(parseSceneRules('{ "rules": {} }', STARTER_SCENE)).toMatch(/"rules" as an array/);
    expect(parseSceneRules("[1, 2]", STARTER_SCENE)).toMatch(/Expected an object/);
    expect(parseSceneRules('{ "rules": [{ "on": { "when": "1 +" }, "do": [] }] }', STARTER_SCENE)).toMatch(
      /rules\[0\]\.on\.when/,
    );
  });
});
