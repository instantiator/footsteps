import type { Page } from "@playwright/test";
import type { GameData, GameId } from "../../../src/entities/data/GameData";
import { isGameReference, type GameRepository } from "../../../src/entities/GameRepository";

/**
 * Serves the game `id` changed by `change`, for a test to adjust it before the page loads it: in its own file, or
 * written out in the repository.
 */
export const patchGame = async (page: Page, id: GameId, change: (game: GameData) => void): Promise<void> => {
  await page.route("**/game-repository.json", async (route) => {
    const response = await route.fetch();
    const repository = (await response.json()) as GameRepository;
    const entry = repository.games[id];
    if (entry !== undefined && !isGameReference(entry)) change(entry);
    await route.fulfill({ response, json: repository });
  });
  await page.route(`**/games/${id}.json`, async (route) => {
    const response = await route.fetch();
    const game = (await response.json()) as GameData;
    change(game);
    await route.fulfill({ response, json: game });
  });
};
