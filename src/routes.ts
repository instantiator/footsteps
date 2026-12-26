import { type RouteConfig, index, route } from "@react-router/dev/routes";

/**
 * The route config: the landing page; a game's landing page, the game itself, the floor calibration it links to, its
 * JSON debug view, its guide, and its setup guide; the scene renderer for game authors (and its own floor calibration); the setup
 * planner for sizing a room's floor; the replay of debug recordings; and the dependencies' licences.
 */
export default [
  index("Home.tsx"),
  route("game/:id", "pages/LocalGameLanding.tsx"),
  route("game/:id/play", "pages/LocalGame.tsx"),
  route("game/:id/calibrate", "pages/LocalCalibrate.tsx"),
  route("game/:id/json", "pages/LocalGameJson.tsx"),
  route("game/:id/guide", "pages/LocalGameGuide.tsx"),
  route("game/:id/setup", "pages/LocalGameSetup.tsx"),
  route("scene-renderer", "pages/SceneRenderer.tsx"),
  route("scene-renderer/calibrate", "pages/SceneRendererCalibrate.tsx"),
  route("setup", "pages/SetupPlanner.tsx"),
  route("replay", "pages/ReplayPage.tsx"),
  route("dependencies", "pages/DependenciesPage.tsx"),
] satisfies RouteConfig;
