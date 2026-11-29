import { useIsClient } from "@uidotdev/usehooks";
import { useEffect, useMemo, useState } from "react";
import { templateMessages } from "../components/core/logic/TemplateChecks";
import Game from "../components/core/Game";
import Tabs from "../components/landing/Tabs";
import AppConfigProvider from "../providers/AppConfigProvider";
import { GameDataProvider } from "../providers/GameDataProvider";
import GameMusicProvider from "../providers/GameMusicProvider";
import GameRepositoryProvider from "../providers/GameRepositoryProvider";
import GameStateProvider from "../providers/GameStateProvider";
import { SCENE_RENDERER_GAME_ID, STARTER_SCENE, sceneRendererRepository } from "./SceneRendererGame";
import "./SceneRenderer.css";

/** How long typing must pause before the scene is rebuilt. */
const REBUILD_DELAY_MS = 400;

/** The value, once it has stopped changing for the rebuild delay. */
const useSettled = (value: string) => {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), REBUILD_DELAY_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return settled;
};

/**
 * A split screen for game authors: a scene's HTML and CSS on the left, in two tabs, with what the validator would say
 * about the HTML, and the scene on the right, rendered in 2.5D with the mouse as feet.
 */
export default function SceneRenderer() {
  const [html, setHtml] = useState(STARTER_SCENE);
  const [css, setCss] = useState("");
  const rendered = useSettled(html);
  const renderedCss = useSettled(css);
  const [wrap, setWrap] = useState(false);
  const [showFloor, setShowFloor] = useState(false);
  const editor = (label: string, value: string, onChange: (value: string) => void) => (
    <textarea
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      spellCheck={false}
      wrap={wrap ? "soft" : "off"}
      style={{ flex: 1, fontFamily: "monospace", whiteSpace: wrap ? "pre-wrap" : "pre" }}
    />
  );

  return (
    <div style={{ display: "flex", height: "100dvh" }}>
      <div
        style={{
          flex: "0 0 35%",
          display: "flex",
          flexDirection: "column",
          padding: "8px",
          gap: "8px",
          fontSize: "13px",
        }}
      >
        <div style={{ display: "flex", gap: "1em" }}>
          <label style={{ marginLeft: "auto" }}>
            <input type="checkbox" checked={wrap} onChange={(event) => setWrap(event.target.checked)} /> Wrap lines
          </label>
          <label>
            <input type="checkbox" checked={showFloor} onChange={(event) => setShowFloor(event.target.checked)} /> Show
            floor
          </label>
        </div>
        <Tabs
          className="scene-editor"
          useHash={false}
          keepMounted
          tabs={[
            { id: "html", label: "Template (HTML)", content: editor("Scene HTML", html, setHtml) },
            { id: "css", label: "Stylesheet (CSS)", content: editor("Scene CSS", css, setCss) },
          ]}
        />
        <ValidationMessages html={rendered} />
      </div>
      <ScenePreview html={rendered} css={renderedCss} showFloor={showFloor} />
    </div>
  );
}

/** What the validator would say about the HTML, as a scene that shows in 2.5D. */
function ValidationMessages({ html }: { html: string }) {
  const { problems, warnings } = useMemo(() => templateMessages(html, true), [html]);
  return (
    <ul id="scene-messages" aria-label="Validation" style={{ margin: 0, paddingLeft: "1.2em" }}>
      {problems.map((message) => (
        <li key={message} className="problem">
          Problem: {message}
        </li>
      ))}
      {warnings.map((message) => (
        <li key={message} className="warning">
          Warning: {message}
        </li>
      ))}
    </ul>
  );
}

/**
 * The HTML played as a game's only scene, with the floor outlined if asked; each change to either starts it afresh.
 * The CSS is a stylesheet beside it, so a change to that restyles the scene as it plays.
 */
function ScenePreview({ html, css, showFloor }: { html: string; css: string; showFloor: boolean }) {
  const repository = useMemo(() => sceneRendererRepository(html), [html]);
  // The game's hooks are client-only, and an in-memory repository is ready during prerendering
  const isClient = useIsClient();

  return (
    <div id="scene-pane" style={{ flex: 1, position: "relative" }}>
      <style>{css}</style>
      {isClient && (
        // The floor outline is a debug aid, which the game reads as it starts
        <AppConfigProvider debug={showFloor}>
          <GameRepositoryProvider source={{ type: "RawRepository", repository }}>
            <GameDataProvider id={SCENE_RENDERER_GAME_ID}>
              <GameStateProvider key={`${showFloor}:${html}`}>
                <GameMusicProvider>
                  <Game />
                </GameMusicProvider>
              </GameStateProvider>
            </GameDataProvider>
          </GameRepositoryProvider>
        </AppConfigProvider>
      )}
    </div>
  );
}
