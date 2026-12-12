import { useCallback, useContext } from "react";
import type { GameSceneTemplateSourceData } from "../entities/data/scenes/GameSceneTemplateComponentData";
import type { GameSource } from "../entities/GameSource";
import { getBaseURL, isDefined, resolveRelativeURL } from "../util/ObjectUtils";
import { GameContentCacheContext } from "./GameContentCacheContext";
import { GameDataContext } from "./GameDataContext";
import { GameRepositoryContext } from "./GameRepositoryContext";

/**
 * Resolves a "local" or "relative" template source to an absolute URL: local sources resolve against the site,
 * relative ones against the directory of the JSON file the game is in.
 * @throws if the repository type can't host that kind of source
 */
export const resolveTemplateURL = (
  sourceType: "local" | "relative",
  templateSource: string,
  repositorySource: GameSource,
  gameBase: string | undefined,
): string => {
  if (sourceType === "relative") return resolveRelativeURL(templateSource, gameBase, "template sources");
  switch (repositorySource.type) {
    case "LocalRepository":
      return new URL(templateSource, getBaseURL()).toString();
    case "RemoteRepository":
      throw new Error("Remote repository does not support local template sources");
    case "RawRepository":
      throw new Error("Raw repository does not support local template sources");
  }
};

/** Fetches a template's text, failing on an error response rather than returning the error page. */
const fetchTemplateText = async (url: string): Promise<string> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Template ${url}: ${response.status} ${response.statusText}`);
  return response.text();
};

/** Loads scene templates, fetching each URL once and sharing the result. */
export default function useContentCache() {
  const { source: repositorySource } = useContext(GameRepositoryContext);
  const { gameBase } = useContext(GameDataContext);
  const { templates } = useContext(GameContentCacheContext);

  const getTemplate = useCallback(
    async (template: GameSceneTemplateSourceData | undefined): Promise<GameSceneTemplateSourceData | undefined> => {
      if (!isDefined(template)) return undefined;
      if (template.sourceType === "embedded") return template;

      const url =
        template.sourceType === "url"
          ? template.templateSource!
          : resolveTemplateURL(template.sourceType, template.templateSource!, repositorySource, gameBase);
      let text = templates.get(url);
      if (!isDefined(text)) {
        text = fetchTemplateText(url);
        templates.set(url, text);
        text.catch(() => templates.delete(url)); // let a later render retry a failed fetch
      }
      return { ...template, content: await text };
    },
    [templates, repositorySource, gameBase],
  );

  return {
    /** Gets a template with its content: embedded as-is, otherwise fetched once per URL. */
    getTemplate,
  };
}
