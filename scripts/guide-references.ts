import type { GameData } from "../src/entities/data/GameData";
import type { GameGuideData } from "../src/entities/data/GameGuideData";

/** The pictures a game's guide and setup guide show, each with its path in the game data: stages, challenges and setup steps. */
export const guideResourceNames = (game: GameData): { path: string; name: string }[] => {
  const names: { path: string; name: string }[] = [];
  const addImages = (images: string[] | undefined, path: string) =>
    images?.forEach((name, index) => names.push({ path: `${path}.images[${index}]`, name }));
  const addGuide = (guide: GameGuideData | undefined, path: string) => {
    if (guide?.image !== undefined) names.push({ path: `${path}.image`, name: guide.image });
    guide?.steps?.forEach((step, index) => addImages(step.images, `${path}.steps[${index}]`));
  };
  game.stages.forEach((stage, s) => {
    addGuide(stage.gameGuideData, `stages[${s}].gameGuideData`);
    stage.challenges.forEach((challenge, c) =>
      addGuide(challenge.gameGuideData, `stages[${s}].challenges[${c}].gameGuideData`),
    );
  });
  game.setupGuide?.forEach((step, index) => addImages(step.images, `setupGuide[${index}]`));
  return names;
};
