import { compileGameRules } from "../components/core/logic/GameRuleCompile";
import type { GameData, GameId } from "../entities/data/GameData";
import type { GameRule } from "../entities/data/scenes/GameSceneData";
import type { GameWeatherData } from "../entities/data/scenes/GameWeatherData";
import courtyard from "../../docs/tutorials/samples/courtyard.html?raw";

/** The renderer's one game. */
export const SCENE_RENDERER_GAME_ID: GameId = "scene-renderer";

/** What the renderer shows before anything is pasted: the courtyard sample from the sample elements tutorial. */
export const STARTER_SCENE = courtyard;

/** The rules and starting state to try in the scene, as typed into the renderer. */
export interface SceneRules {
  /** The scene component's rules. */
  rules?: GameRule[];
  /** The scene component's state when it starts. */
  initialState?: Record<string, unknown>;
}

/** How the renderer plays the scene, beyond its template. */
interface SceneOptions extends SceneRules {
  /** Plays by camera where there is one, falling back to the mouse as feet. */
  camera?: boolean;
  /** The weather in the scene. */
  weather?: GameWeatherData[];
}

/** A repository whose games are all written out inline, as the renderer's always is. */
export interface InlineGameRepository {
  /** The games, keyed by id. */
  games: Record<GameId, GameData>;
}

/**
 * A repository of one 2.5D game whose opening scene is the given template, with any rules and starting state, played
 * with the mouse as feet (or the camera, if asked). A game always opens on an overview scene, so the template is the
 * stages overview, and the one stage is never entered.
 */
export const sceneRendererRepository = (
  html: string,
  { rules, initialState, camera = false, weather }: SceneOptions = {},
): InlineGameRepository => ({
  games: {
    [SCENE_RENDERER_GAME_ID]: {
      title: "Scene renderer",
      description: "A pasted scene, rendered as it would play.",
      modules: {
        scene: "2.5D",
        avatar: camera ? { mode: "camera", fallback: "mouse-feet" } : { mode: "mouse-feet" },
      },
      scenes: [
        {
          purpose: "game-overview-stages",
          weather,
          component: {
            type: "template",
            data: {},
            foregroundTemplate: { sourceType: "embedded", content: html },
            foregroundTemplateStyle: { width: "100%", height: "100%" },
            rules,
            initialState,
          },
        },
      ],
      stages: [
        {
          id: "unused",
          challenges: [
            {
              id: "unused",
              scenes: [{ purpose: "challenge-in-progress", component: { type: "scroll", contents: [], data: {} } }],
              solution: { answers: [] },
            },
          ],
        },
      ],
      gameContainerStyle: {},
    },
  },
});

/** Whether parsed JSON has the shape of {@link SceneRules}; the rule compile checks the rules themselves. */
const isSceneRules = (value: unknown): value is SceneRules =>
  typeof value === "object" &&
  value !== null &&
  !Array.isArray(value) &&
  (!("rules" in value) || Array.isArray(value.rules)) &&
  (!("initialState" in value) || (typeof value.initialState === "object" && value.initialState !== null));

/**
 * Reads the rules box: blank for none, else a JSON object with `rules` and `initialState`, which must compile as a
 * game's would.
 * @returns the rules, or what is wrong with them
 */
export const parseSceneRules = (text: string, html: string): SceneRules | string => {
  if (text.trim() === "") return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    return `Not JSON: ${error instanceof Error ? error.message : String(error)}`;
  }
  if (!isSceneRules(parsed)) return 'Expected an object, with "rules" as an array and "initialState" as an object';
  try {
    compileGameRules(sceneRendererRepository(html, parsed).games[SCENE_RENDERER_GAME_ID]);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  return parsed;
};
