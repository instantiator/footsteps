import type { GameSceneTemplateSourceData } from "../../../entities/data/scenes/GameSceneTemplateComponentData";
import type { GameStageState } from "../../../entities/state/GameStageState";
import type { GameState } from "../../../entities/state/GameState";

/** The game state plus derived values, for templates, which can only look values up. */
export type DecoratedGameState = Omit<GameState, "stages"> & {
  /** Each stage's state, with its template values. */
  stages: DecoratedStageState[];
  /** The number of stages in the game. */
  totalStages: number;
};

/** A stage's state plus derived values, for templates. */
export type DecoratedStageState = GameStageState & {
  /** Zero-based position in the game's stages. */
  index: number;
  /** One-based position, for scene to players. */
  oneIndex: number;
  /** The stage is completed. */
  showCompleted: boolean;
  /** The stage is available to play: unlocked and not yet completed. */
  showUnlocked: boolean;
  /** The stage is locked. */
  showLocked: boolean;
};

/**
 * The helpers templates may use besides Handlebars' own. `chars` splits text into its characters, for styling each
 * letter (`{{#each (chars line)}}<span style="--i: {{@index}}">{{this}}</span>{{/each}}`); spaces become no-break
 * spaces, so a span holding one keeps its width.
 */
export const TEMPLATE_HELPERS = {
  /** The text's characters, or none if it isn't text. */
  chars: (text: unknown): string[] =>
    typeof text === "string" ? Array.from(text, (char) => (char === " " ? "\u00a0" : char)) : [],
};

/** Adds the derived template values to a game state. */
export const decorateGameState = (gameState: GameState): DecoratedGameState => ({
  ...gameState,
  stages: gameState.stages.map((stageState, index) => ({
    ...stageState,
    index,
    oneIndex: index + 1,
    showCompleted: stageState.completion === "completed",
    showUnlocked: stageState.completion !== "completed" && stageState.availability === "unlocked",
    showLocked: stageState.availability === "locked",
  })),
  totalStages: gameState.stages.length,
});

/**
 * A readable, stable id for a template's container: its source type and location, or the
 * given fallback (a React useId(), so it matches between the prerendered HTML and the browser).
 */
export const summariseTemplateSource = (source: GameSceneTemplateSourceData | undefined, fallbackId: string) =>
  `${source?.sourceType ?? "undefined"}:${source?.templateSource ?? `uid:${fallbackId}`}`;

/** Splits text into its trimmed, non-empty lines. */
export const parseLines = (text: string | undefined): string[] => {
  if (!text) {
    return [];
  }
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
};

/** Something that happened inside a scene's template that rules can respond to. */
export interface SceneDomEvent {
  /** A click (or key activation), the mouse moving over or out of an element, or the end of a CSS animation or transition. */
  kind: "click" | "mouseOver" | "mouseOut" | "animationEnd" | "transitionEnd";
  /** The element the event happened on. */
  target: Element;
  /** The scene's template container, where matching stops. */
  root: Element;
  /** The animation's name, or the transitioned property. */
  name?: string;
  /** For mouse moves: the element the mouse came from (over) or went to (out), if any. */
  related?: Element | null;
}

/**
 * The element matching a selector that the event happened in: the target itself or its nearest matching ancestor,
 * inside the scene's container (never the container itself).
 */
export const matchTarget = ({ target, root }: Pick<SceneDomEvent, "target" | "root">, selector: string) => {
  const element = target.closest(selector);
  return element !== null && element !== root && root.contains(element) ? element : undefined;
};

/**
 * Sent from a template container each time its template has rendered, marked in `data-rendered` with the scene and run
 * it rendered for: a container can move on to another scene that is on the same run.
 */
export const TEMPLATE_RENDERED_EVENT = "footsteps-template-rendered";

/** The `data-rendered` mark of a template container rendered for a run of a scene. */
export const renderedMark = (scope: string, run: number): string => `${scope}#${run}`;

/** The template containers of a scene (one per layer), by its scope. */
export const sceneRoots = (scope: string): Element[] =>
  Array.from(document.querySelectorAll("[data-scene-scope]")).filter(
    (element) => element instanceof HTMLElement && element.dataset.sceneScope === scope,
  );

/**
 * Calls `then` once every template of a scene has rendered for this run of it: at once if they already have, else when
 * the last one does. A scene's templates can mount after it starts (once its required resources have loaded), so one
 * with none in place yet is still waiting.
 * @returns how to stop waiting
 */
export const whenTemplatesRendered = (scope: string, run: number, then: () => void): (() => void) => {
  const rendered = () => {
    const roots = sceneRoots(scope);
    return (
      roots.length > 0 &&
      roots.every((root) => root instanceof HTMLElement && root.dataset.rendered === renderedMark(scope, run))
    );
  };
  const onRendered = () => {
    if (!rendered()) return;
    stop();
    then();
  };
  const stop = () => {
    clearTimeout(timer);
    document.removeEventListener(TEMPLATE_RENDERED_EVENT, onRendered);
  };
  document.addEventListener(TEMPLATE_RENDERED_EVENT, onRendered);
  const timer = setTimeout(onRendered, 0);
  return stop;
};
