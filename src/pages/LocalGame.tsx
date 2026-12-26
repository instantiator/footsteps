import { useMemo } from "react";
import { useParams } from "react-router";
import { loadCameraChoice } from "../components/camera/CameraChoice";
import { cameraKeyOf, loadPlayerScaling } from "../components/camera/FloorCalibration";
import Game from "../components/core/Game";
import GamePermissionGuard from "../components/core/GamePermissionGuard";
import ProgressSender from "../components/guide/ProgressSender";
import type { GameId } from "../entities/data/GameData";
import RecorderProvider from "../debug/RecorderProvider";
import AppConfigProvider from "../providers/AppConfigProvider";
import { GameDataProvider } from "../providers/GameDataProvider";
import GameMusicProvider from "../providers/GameMusicProvider";
import GameRepositoryProvider from "../providers/GameRepositoryProvider";
import GameStateProvider from "../providers/GameStateProvider";

/**
 * Plays the game with the id in the route, loaded from the local repository (`public/game-repository.json`), drawing
 * and moving players as the camera's calibration says, unless the URL says otherwise. Sends its progress for the
 * game's guide to follow.
 */
export default function LocalGame() {
  const { id } = useParams();
  const scaling = useMemo(() => loadPlayerScaling(cameraKeyOf(loadCameraChoice())), []);

  return (
    <>
      <AppConfigProvider {...scaling}>
        <GameRepositoryProvider source={{ type: "LocalRepository", path: "game-repository.json" }}>
          <GameDataProvider id={id as GameId}>
            <GamePermissionGuard>
              <GameStateProvider>
                <ProgressSender />
                <GameMusicProvider>
                  <RecorderProvider>
                    <Game />
                  </RecorderProvider>
                </GameMusicProvider>
              </GameStateProvider>
            </GamePermissionGuard>
          </GameDataProvider>
        </GameRepositoryProvider>
      </AppConfigProvider>
    </>
  );
}
