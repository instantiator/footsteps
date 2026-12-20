import type { GameData } from "../../../entities/data/GameData";
import { isDefined } from "../../../util/ObjectUtils";
import type { SceneToCompile } from "./GameRuleCompile";
import { actionsWithin } from "./GameRuleUtils";

/** Games whose authors have been warned already: React compiles a game twice in development, as it may in future. */
const warnedGames = new WeakSet<GameData>();

/** Warns a game's author about what is probably a mistake in it, once for each game. */
export const warnAuthorOnce = (game: GameData, scenes: SceneToCompile[]): void => {
  if (warnedGames.has(game)) return;
  warnedGames.add(game);
  warnUnheardNames(scenes);
  warnTypedAnswersByCamera(scenes);
};

/**
 * Warns about a dialog or scroll asking for a typed answer in a scene the camera can be on for: camera players turn
 * its pages by hand, but can't type, so someone needs the keyboard.
 */
const warnTypedAnswersByCamera = (scenes: SceneToCompile[]): void => {
  for (const { scene, path, modes } of scenes) {
    const { component } = scene;
    if (!modes.has("camera") || !("contents" in component)) continue;
    component.contents.forEach(({ showInput }, p) => {
      if (showInput)
        console.warn(`${path} › contents[${p}]: a typed answer can't be given by camera, only by keyboard`);
    });
  }
};

/** The names a game's actions have, and the events they raise. */
const namesIn = (scenes: SceneToCompile[]) => {
  const actions = scenes.flatMap(({ scene }) =>
    (scene.component.rules ?? []).flatMap((rule) => actionsWithin(rule.do, "").map(([action]) => action)),
  );
  return {
    named: new Set(actions.flatMap(({ name }) => (isDefined(name) ? [name] : []))),
    raised: new Set(actions.flatMap((action) => ("raise" in action ? [action.raise] : []))),
  };
};

/** Warns about rules following a named action or raised event that nothing in the game names or raises: a typo. */
const warnUnheardNames = (scenes: SceneToCompile[]): void => {
  const { named, raised } = namesIn(scenes);
  for (const { scene, path } of scenes) {
    (scene.component.rules ?? []).forEach(({ on }, r) => {
      const where = `${path} › rules[${r}].on`;
      const name = "actionStart" in on ? on.actionStart : "actionEnd" in on ? on.actionEnd : undefined;
      if (isDefined(name) && !named.has(name)) console.warn(`${where}: no action is named "${name}"`);
      if ("raised" in on && !raised.has(on.raised)) console.warn(`${where}: nothing raises "${on.raised}"`);
    });
  }
};
