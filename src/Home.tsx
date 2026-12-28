import { Link } from "react-router";
import Attributions from "./components/landing/Attributions";
import LocalListing from "./components/landing/LocalListing";
import Tabs from "./components/landing/Tabs";
import "./components/landing/GamePanel.css";
import "./HomePage.css";
import AppConfigProvider from "./providers/AppConfigProvider";
import useAppConfig from "./providers/AppConfigHook";
import GameRepositoryProvider from "./providers/GameRepositoryProvider";
import { usePageTitle } from "./util/PageTitle";

/** Where the code and its licence live. */
const REPOSITORY = "https://github.com/instantiator/footsteps";

/** Where the site is served from, for checking a deployment; shown only with `?debug=true`. */
function BasePath() {
  return useAppConfig().debug ? <> Base path: {import.meta.env.BASE_URL}</> : null;
}

/** The links for planning the play space, designing scenes and replaying recordings. */
function SetupAndDesign() {
  return (
    <>
      <p>
        <Link to="/setup">Plan your space</Link>: check room dimensions and camera position
      </p>
      <p>
        <Link to="/scene-renderer">Scene designer</Link>: scene HTML live editor
      </p>
      <p>
        <Link to="/replay">Replay a recording</Link>: review and debug recorded sessions
      </p>
    </>
  );
}

/** The dependencies' licences, then each game's credits. */
function AttributionsTab() {
  return (
    <>
      <p>
        <Link to="/dependencies">Dependencies</Link>: the packages Footsteps is built with, and their licences.
      </p>
      <Attributions />
    </>
  );
}

/**
 * The home page, sized to the window: the title, tabs for the local repository's promoted games, its other games (the
 * archive), setup and design, and the attributions, then a footer with the licence and the source code.
 */
export default function Home() {
  usePageTitle("Footsteps");
  return (
    <div className="home">
      <h1 className="game-panel home-title">
        <span aria-hidden="true">👣</span> Footsteps
      </h1>
      <GameRepositoryProvider source={{ type: "LocalRepository", path: "game-repository.json" }}>
        <Tabs
          className="home-tabs"
          tabs={[
            { id: "games", label: "Games", content: <LocalListing promoted /> },
            { id: "archive", label: "Archive", content: <LocalListing promoted={false} /> },
            { id: "setup-and-design", label: "Setup and design", content: <SetupAndDesign /> },
            { id: "attributions", label: "Attributions", content: <AttributionsTab /> },
          ]}
        />
      </GameRepositoryProvider>
      <footer className="home-footer">
        Footsteps is released under the <a href={`${REPOSITORY}/blob/main/LICENSE`}>MIT license</a>. Source code at:{" "}
        <a href={REPOSITORY}>instantiator/footsteps</a>.
        <AppConfigProvider>
          <BasePath />
        </AppConfigProvider>
      </footer>
    </div>
  );
}
