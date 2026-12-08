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
import RecorderProvider from "../debug/RecorderProvider";
import {
  SCENE_RENDERER_GAME_ID,
  STARTER_SCENE,
  parseSceneRules,
  sceneRendererRepository,
  type SceneRules,
} from "./SceneRendererGame";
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

/** The renderer's switches, beside the editors. */
interface Switches {
  /** Whether the editors wrap long lines. */
  wrap: boolean;
  /** Whether the floor is outlined, as the debug aids do. */
  showFloor: boolean;
  /** Whether the default floor is used, as in the docs' pictures, rather than this browser's calibrated one. */
  defaultFloor: boolean;
  /** Whether the scene plays by camera where there is one, so it can be recorded. */
  camera: boolean;
}

/** Each switch, and its checkbox's label. */
const SWITCH_LABELS: [keyof Switches, string][] = [
  ["wrap", "Wrap lines"],
  ["showFloor", "Show floor"],
  ["defaultFloor", "Default floor"],
  ["camera", "Camera"],
];

/** A row of checkboxes for the switches. */
function SwitchBoxes({ switches, onChange }: { switches: Switches; onChange: (switches: Switches) => void }) {
  return (
    <div style={{ display: "flex", gap: "1em", justifyContent: "flex-end", flexWrap: "wrap" }}>
      {SWITCH_LABELS.map(([key, label]) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={switches[key]}
            onChange={(event) => onChange({ ...switches, [key]: event.target.checked })}
          />{" "}
          {label}
        </label>
      ))}
    </div>
  );
}

/** The rules typed so far that compile, and what is wrong with the latest, if anything. */
const useSceneRules = (text: string, html: string) => {
  const parsed = useMemo(() => parseSceneRules(text, html), [text, html]);
  const [good, setGood] = useState<SceneRules>({});
  // Kept while the latest is broken, so the scene plays on with the last rules that worked
  if (typeof parsed !== "string" && parsed !== good) setGood(parsed);
  return { rules: good, problem: typeof parsed === "string" ? parsed : undefined };
};

/**
 * A split screen for game authors: a scene's HTML, CSS, and rules and starting state, on the left in three tabs, with
 * what the validator would say about them, and the scene on the right, rendered in 2.5D with the mouse as feet (or the
 * camera, which can then be recorded).
 */
export default function SceneRenderer() {
  const [html, setHtml] = useState(STARTER_SCENE);
  const [css, setCss] = useState("");
  const [rulesText, setRulesText] = useState("");
  const rendered = useSettled(html);
  const renderedCss = useSettled(css);
  const { rules, problem } = useSceneRules(useSettled(rulesText), rendered);
  const [switches, setSwitches] = useState<Switches>({
    wrap: false,
    showFloor: false,
    defaultFloor: false,
    camera: false,
  });
  const editor = (label: string, value: string, onChange: (value: string) => void) => (
    <textarea
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      spellCheck={false}
      wrap={switches.wrap ? "soft" : "off"}
      style={{ flex: 1, fontFamily: "monospace", whiteSpace: switches.wrap ? "pre-wrap" : "pre" }}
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
        <SwitchBoxes switches={switches} onChange={setSwitches} />
        <Tabs
          className="scene-editor"
          useHash={false}
          keepMounted
          tabs={[
            { id: "html", label: "Template (HTML)", content: editor("Scene HTML", html, setHtml) },
            { id: "css", label: "Stylesheet (CSS)", content: editor("Scene CSS", css, setCss) },
            { id: "rules", label: "Rules (JSON)", content: editor("Scene rules", rulesText, setRulesText) },
          ]}
        />
        <ValidationMessages html={rendered} rulesProblem={problem} />
      </div>
      <ScenePreview html={rendered} css={renderedCss} rules={rules} switches={switches} />
    </div>
  );
}

/** What the validator would say about the HTML, as a scene that shows in 2.5D, and what is wrong with the rules. */
function ValidationMessages({ html, rulesProblem }: { html: string; rulesProblem?: string }) {
  const { problems, warnings } = useMemo(() => templateMessages(html, true), [html]);
  return (
    <ul id="scene-messages" aria-label="Validation" style={{ margin: 0, paddingLeft: "1.2em" }}>
      {rulesProblem && (
        <li className="problem">Problem in the rules, so the last ones that worked play: {rulesProblem}</li>
      )}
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
 * The HTML played as a game's only scene, with its rules, the floor outlined if asked; each change to any of them, or
 * to a switch, starts it afresh. The CSS is a stylesheet beside it, so a change to that restyles the scene as it plays.
 */
function ScenePreview({
  html,
  css,
  rules,
  switches: { showFloor, defaultFloor, camera },
}: {
  html: string;
  css: string;
  rules: SceneRules;
  switches: Switches;
}) {
  const repository = useMemo(() => sceneRendererRepository(html, { ...rules, camera }), [html, rules, camera]);
  // The game's hooks are client-only, and an in-memory repository is ready during prerendering
  const isClient = useIsClient();

  return (
    <div id="scene-pane" style={{ flex: 1, position: "relative" }}>
      <style>{css}</style>
      {isClient && (
        // The floor outline is a debug aid, and the floor is read, as the game starts
        <AppConfigProvider debug={showFloor} defaultFloor={defaultFloor}>
          <GameRepositoryProvider source={{ type: "RawRepository", repository }}>
            <GameDataProvider id={SCENE_RENDERER_GAME_ID}>
              <GameStateProvider key={JSON.stringify([showFloor, defaultFloor, repository])}>
                <GameMusicProvider>
                  <RecorderProvider>
                    <Game />
                  </RecorderProvider>
                </GameMusicProvider>
              </GameStateProvider>
            </GameDataProvider>
          </GameRepositoryProvider>
        </AppConfigProvider>
      )}
    </div>
  );
}
