import { expect, type Page } from "@playwright/test";
import { SCENE_25D_CLASS } from "../../../src/components/camera/PlayerPosition";

/**
 * Stands the mouse on a reset scene's Start. In a 2.5D scene Start is a floor area, so this waits for it to be placed
 * first: hovering its plain box would leave the pointer off where it is drawn, and the stage would never begin.
 */
export const standOnStart = async (page: Page): Promise<void> => {
  const start = page.locator("#reset-start");
  await expect
    .poll(() =>
      start.evaluate(
        (element: HTMLElement, scene25d) => !element.closest(`.${scene25d}`) || element.style.transform !== "",
        SCENE_25D_CLASS,
      ),
    )
    .toBe(true);
  // Forced, as Start takes no pointer while its scene changes, and other elements may be drawn over it
  await start.hover({ force: true });
};
