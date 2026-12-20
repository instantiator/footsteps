import type { Page } from "@playwright/test";
import { DEFAULT_CORNERS, type Corners } from "../../../src/components/camera/FloorGeometry";
import type { GameSceneMode } from "../../../src/entities/data/scenes/GameSceneData";
import type { GameData } from "../../../src/entities/data/GameData";
import { installCameraDrawCounter } from "./cameraDraws";
import { installFakeCamera } from "./fakeCamera";
import { patchGame } from "./patchRepository";

/** How long the vision model may take to download, start, and draw its first frames. */
export const MODEL_TIMEOUT = 120_000;

/** The only game in the repository, patched to switch camera mode on for a test. */
const GAME_ID = "magic-trifle";

/** How the camera behaves on the game's scenes. */
export interface CameraGameOptions {
  /** Whether the preview shows; defaults to true. */
  preview?: boolean;
  /** A stage whose shared scene turns the camera off. */
  cameraOffStage?: string;
  /** Appended to the game's URL, eg. "?debug=true". */
  query?: string;
  /** Photos for the fake camera to show; see {@link installFakeCamera}. */
  photos?: Record<string, string>;
  /** The fake camera's resolution; see {@link installFakeCamera}. */
  cameraSize?: { width: number; height: number };
  /** How the game's scenes are laid out; the game's own setting if omitted. */
  sceneMode?: GameSceneMode;
  /** Turns the camera on in the challenges' scenes too, such as its scrolls: the first challenge of each chunk. */
  cameraOnChallenges?: boolean;
  /** Paints when each frame was painted across the top of the fake camera's picture; see {@link installFakeCamera}. */
  timeCode?: boolean;
  /** Changes the game further before the page loads it. */
  change?: (game: GameData) => void;
}

/**
 * Saves a floor calibration for a camera before the page loads, as a player would on the calibration page, so a game
 * with 2.5D scenes can start. It is saved again on every page load.
 * @param deviceId the camera chosen on the landing page, at the configured size; the system default if omitted
 */
export const seedCalibration = async (page: Page, corners: Corners = DEFAULT_CORNERS, deviceId = "default") => {
  await page.addInitScript(
    ({ key, saved }) => localStorage.setItem("footsteps:floor-calibrations", JSON.stringify({ [key]: saved })),
    { key: `${deviceId}@1280x720`, saved: corners },
  );
};

/** Turns the camera on for the challenges, without the typed answers camera players can't give. */
const cameraOnChallenges = (game: GameData) => {
  // The first of each chunk, as only one challenge shown together may turn the camera on
  const firsts = game.stages.flatMap(({ challenges, challengeChunking = 1 }) =>
    challenges.filter((_, index) => index % challengeChunking === 0),
  );
  for (const scene of firsts.flatMap((challenge) => challenge.scenes)) {
    scene.avatar = { mode: "camera", fallback: "mouse" };
  }
  // Camera players can't type, and a chunk's camera is on for all of it, so typed answers would only draw a warning
  for (const { component } of game.stages.flatMap(({ challenges }) => challenges.flatMap(({ scenes }) => scenes))) {
    if ("contents" in component) component.contents.forEach((page) => delete page.showInput);
  }
};

/** Intercepts the game and switches camera mode on, with the options the test needs. */
const patchCameraGame = async (page: Page, options: CameraGameOptions): Promise<void> => {
  await patchGame(page, GAME_ID, (game) => {
    game.modules = { ...game.modules, avatar: { mode: "camera", fallback: "mouse", preview: options.preview ?? true } };
    if (options.sceneMode) game.modules.scene = options.sceneMode;

    if (options.cameraOnChallenges) cameraOnChallenges(game);

    if (options.cameraOffStage) {
      const stage = game.stages.find(({ id }) => id === options.cameraOffStage);
      const scene = stage?.scenes?.[0];
      if (!scene) throw new Error(`no scene on stage ${options.cameraOffStage}`);
      scene.avatar = { mode: "mouse" };
    }

    options.change?.(game);
  });
};

/** Loads the game with a fake camera, and motion off so transitions are immediate. */
export const openCameraGame = async (page: Page, options: CameraGameOptions = {}): Promise<void> => {
  await page.context().grantPermissions(["camera"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await installFakeCamera(page, options.photos, options.cameraSize, options.timeCode);
  await installCameraDrawCounter(page);
  await patchCameraGame(page, options);
  await seedCalibration(page); // the game is 2.5D unless a test says otherwise, so a granted camera needs a floor
  await page.goto(`/game/${GAME_ID}/play${options.query ?? ""}`);
};
