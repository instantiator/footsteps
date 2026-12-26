import { useParams } from "react-router";
import GameGuide from "../components/guide/GameGuide";
import type { GameId } from "../entities/data/GameData";
import AppConfigProvider from "../providers/AppConfigProvider";
import { GameDataProvider } from "../providers/GameDataProvider";
import GameRepositoryProvider from "../providers/GameRepositoryProvider";

/** Shows the game guide for the game with the id in the route, loaded from the local repository. */
export default function LocalGameGuide() {
  const { id } = useParams();

  return (
    <AppConfigProvider>
      <GameRepositoryProvider source={{ type: "LocalRepository", path: "game-repository.json" }}>
        <GameDataProvider id={id as GameId}>
          <GameGuide />
        </GameDataProvider>
      </GameRepositoryProvider>
    </AppConfigProvider>
  );
}
