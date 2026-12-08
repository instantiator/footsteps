import type { Page } from "@playwright/test";
import type { GameRepository } from "../../../src/entities/GameRepository";

/** Serves the game repository changed by `change`, for a test to adjust games before the page loads them. */
export const patchRepository = async (page: Page, change: (repository: GameRepository) => void): Promise<void> => {
  await page.route("**/game-repository.json", async (route) => {
    const response = await route.fetch();
    const repository = (await response.json()) as GameRepository;
    change(repository);
    await route.fulfill({ response, json: repository });
  });
};
