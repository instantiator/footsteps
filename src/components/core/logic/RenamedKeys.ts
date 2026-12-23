/** Game data keys that were renamed, and their new names, named in the error for old game data. */
const RENAMED_KEYS: Record<string, string> = { displays: "scenes", resetDisplay: "resetScene", camera: "avatar" };

/** How to rewrite a renamed key's value, where it changed shape too. */
const RENAME_HINTS: Record<string, string> = {
  camera: ': requirement "required" → mode "camera"; "enabled" → mode "camera", fallback "mouse"; false → mode "mouse"',
};

/** Wording shared by the removed style keys. */
const STYLE_REMOVED = "put a colour or image on a full-size element in backgroundTemplate; templates fill their box";

/** Game data keys that were removed, and what to do instead, named in the error for old game data. */
const REMOVED_KEYS: Record<string, string> = {
  foregroundTemplate:
    "move what stands among the players (floor items, walls, screen-foreground) to interactionTemplate, and HUD content (scores, timers, hints) to overlayTemplate",
  backgroundStyle: STYLE_REMOVED,
  foregroundStyle: STYLE_REMOVED,
  backgroundTemplateStyle: STYLE_REMOVED,
  foregroundTemplateStyle: STYLE_REMOVED,
  includePlayers: "a transition now always hides the players with the rest of the scene; remove it",
};

/** Keys whose values belong to the author, so may use any names. */
const AUTHOR_KEYS = new Set(["data", "initialState"]);

/**
 * Finds keys in game or repository data that were renamed or removed, so old data fails saying what to use instead.
 * Has no imports, so the validation scripts can run it directly.
 * @param value parsed JSON
 * @param path where `value` is, for the messages
 * @returns one message per old key, eg. `stages[0].scenes[1]: "resetDisplay" is now "resetScene"`, with how to
 * rewrite its value where that changed too, or `…: "backgroundStyle" is gone: …` with what to do instead
 */
export const renamedKeyProblems = (value: unknown, path = ""): string[] => {
  if (Array.isArray(value)) return value.flatMap((item, i) => renamedKeyProblems(item, `${path}[${i}]`));
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const where = path === "" ? key : `${path}.${key}`;
    const renamed = Object.hasOwn(RENAMED_KEYS, key)
      ? [`${path || "game"}: "${key}" is now "${RENAMED_KEYS[key]}"${RENAME_HINTS[key] ?? ""}`]
      : Object.hasOwn(REMOVED_KEYS, key)
        ? [`${path || "game"}: "${key}" is gone: ${REMOVED_KEYS[key]}`]
        : [];
    return AUTHOR_KEYS.has(key) ? renamed : [...renamed, ...renamedKeyProblems(child, where)];
  });
};
