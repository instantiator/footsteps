import { useIsClient } from "@uidotdev/usehooks";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { templateMessages, type TemplateMessages } from "../components/core/logic/TemplateChecks";
import { TEMPLATE_RENDERED_EVENT } from "../components/core/logic/TemplateUtils";
import { FLOOR_ITEM_SELECTOR } from "../components/core/layout/FloorPlacement";
import { stackingContextWarnings } from "../components/core/layout/StackingContexts";
import Game from "../components/core/Game";
import Tabs, { type Tab } from "../components/landing/Tabs";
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
  type SceneHtml,
  type SceneRules,
} from "./SceneRendererGame";
import type { LayerHint } from "../components/core/scene/GameSceneComponent";
import { WEATHER_TYPES, type GameWeatherData, type GameWeatherType } from "../entities/data/scenes/GameWeatherData";
import {
  EXTENT_KEYWORDS,
  defaultExtents,
  noPicks,
  weatherFromPicks,
  type ExtentChoices,
  type ExtentSide,
  type WeatherPick,
  type WeatherPicks,
} from "./SceneRendererWeather";
import SceneRendererCamera from "./SceneRendererCamera";
import type { CameraChoice } from "../components/camera/CameraChoice";
import "./SceneRenderer.css";

/** How long typing must pause before the scene is rebuilt. */
const REBUILD_DELAY_MS = 400;

/** The value, once it has stopped changing for the rebuild delay. */
const useSettled = <T,>(value: T) => {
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

/** A row of checkboxes for the switches, then any controls that go with them. */
function SwitchBoxes({
  switches,
  onChange,
  children,
}: {
  switches: Switches;
  onChange: (switches: Switches) => void;
  children?: ReactNode;
}) {
  return (
    <div style={{ display: "flex", gap: "1em", justifyContent: "flex-end", alignItems: "center", flexWrap: "wrap" }}>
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
      {children}
    </div>
  );
}

/** The extent of the picked weather: a select for each side, with a number field when "number" is chosen. */
function ExtentSelects({ choices, onChange }: { choices: ExtentChoices; onChange: (choices: ExtentChoices) => void }) {
  const sides = Object.keys(EXTENT_KEYWORDS) as ExtentSide[];
  return (
    <>
      {sides.map((side) => (
        <label key={side}>
          {side}{" "}
          <select
            value={choices[side].choice}
            onChange={(event) => onChange({ ...choices, [side]: { ...choices[side], choice: event.target.value } })}
          >
            {["default", ...EXTENT_KEYWORDS[side], "number"].map((choice) => (
              <option key={choice}>{choice}</option>
            ))}
          </select>
          {choices[side].choice === "number" && (
            <input
              type="number"
              aria-label={`${side} extent`}
              value={choices[side].value}
              onChange={(event) =>
                onChange({ ...choices, [side]: { ...choices[side], value: Number(event.target.value) } })
              }
              style={{ width: "5em" }}
            />
          )}
        </label>
      ))}
    </>
  );
}

/**
 * Picks weather for the scene, in its own tab: a checkbox and intensity slider for each kind, one extent for them all,
 * and the JSON to copy into a scene's `weather`.
 */
function WeatherPicker({
  picks,
  extents,
  onPicks,
  onExtents,
}: {
  picks: WeatherPicks;
  extents: ExtentChoices;
  onPicks: (picks: WeatherPicks) => void;
  onExtents: (extents: ExtentChoices) => void;
}) {
  const change = (type: GameWeatherType, pick: Partial<WeatherPick>) =>
    onPicks({ ...picks, [type]: { ...picks[type], ...pick } });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "4px", padding: "8px", overflowY: "auto" }}>
      {WEATHER_TYPES.map((type) => (
        <div key={type} style={{ display: "flex", gap: "0.5em", alignItems: "center" }}>
          <label style={{ flex: "0 0 6em" }}>
            <input
              type="checkbox"
              checked={picks[type].on}
              onChange={(event) => change(type, { on: event.target.checked })}
            />{" "}
            {type}
          </label>
          <input
            type="range"
            aria-label={`${type} intensity`}
            min={0}
            max={1}
            step={0.05}
            value={picks[type].intensity}
            onChange={(event) => change(type, { intensity: Number(event.target.value) })}
          />
        </div>
      ))}
      <div style={{ display: "flex", gap: "1em", flexWrap: "wrap" }}>
        <ExtentSelects choices={extents} onChange={onExtents} />
      </div>
      <pre aria-label="Weather JSON" style={{ margin: 0, whiteSpace: "pre-wrap" }}>
        {JSON.stringify(weatherFromPicks(picks, extents))}
      </pre>
    </div>
  );
}

/** The weather picked for the scene, and the picker to pick it with. */
const useWeatherPicker = () => {
  const [picks, setPicks] = useState(noPicks);
  const [extents, setExtents] = useState(defaultExtents);
  const weather = useMemo(() => weatherFromPicks(picks, extents), [picks, extents]);
  const picker = <WeatherPicker picks={picks} extents={extents} onPicks={setPicks} onExtents={setExtents} />;
  return { weather, picker };
};

/** Asks before the page is closed or reloaded while there are edits it would lose. */
const useLeaveWarning = (edited: boolean) => {
  useEffect(() => {
    if (!edited) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [edited]);
};

/** The rules typed so far that compile, and what is wrong with the latest, if anything. */
const useSceneRules = (text: string, html: SceneHtml) => {
  const parsed = useMemo(() => parseSceneRules(text, html), [text, html]);
  const [good, setGood] = useState<SceneRules>({});
  // Kept while the latest is broken, so the scene plays on with the last rules that worked
  if (typeof parsed !== "string" && parsed !== good) setGood(parsed);
  return { rules: good, problem: typeof parsed === "string" ? parsed : undefined };
};

/** The layers with an HTML tab each, back to front, and their names. */
const LAYERS: [LayerHint, string][] = [
  ["background", "Background"],
  ["interaction", "Interaction"],
  ["overlay", "Overlay"],
];

/** No messages, for a tab with nothing to report. */
const NO_MESSAGES: TemplateMessages = { problems: [], warnings: [] };

/** A tab's label, with how many messages it has, so they're noticed while another tab is shown. */
const labelled = (label: string, { problems, warnings }: TemplateMessages) => {
  const count = problems.length + warnings.length;
  return count > 0 ? `${label} · ${count}` : label;
};

/** A tab of text, such as "Rules (JSON)", with the messages about it underneath, counted on its label. */
const checkedTab = (name: string, kind: string, editor: ReactNode, messages: TemplateMessages): Tab => ({
  id: name.toLowerCase(),
  label: labelled(`${name} (${kind})`, messages),
  content: (
    <>
      {editor}
      <Messages label={`${name} messages`} messages={messages} />
    </>
  ),
});

/** The switches as the page opens: all off. */
const NO_SWITCHES: Switches = { wrap: false, showFloor: false, defaultFloor: false, camera: false };

/** A box for one of the scene's texts, which wraps long lines if asked. */
const textEditor = (wrap: boolean) => (label: string, value: string, onChange: (value: string) => void) => (
  <textarea
    aria-label={label}
    value={value}
    onChange={(event) => onChange(event.target.value)}
    spellCheck={false}
    wrap={wrap ? "soft" : "off"}
    style={{ flex: 1, fontFamily: "monospace", whiteSpace: wrap ? "pre-wrap" : "pre" }}
  />
);

/** What is wrong with the rules, as the rules tab's messages. */
const rulesMessages = (problem?: string): TemplateMessages =>
  problem
    ? { problems: [`the rules don't work, so the last ones that worked play: ${problem}`], warnings: [] }
    : NO_MESSAGES;

/**
 * What the game warns of as the interaction layer renders, and as the CSS changes: floor items that can't sort among
 * the players. Kept as they are while they stay the same, as templates can render often.
 */
const useStackingWarnings = (css: string): string[] => {
  const [warnings, setWarnings] = useState<string[]>([]);
  useEffect(() => {
    const check = () => {
      const layer = document.getElementById("scene-interaction");
      const found = layer
        ? [...stackingContextWarnings(layer.querySelectorAll(FLOOR_ITEM_SELECTOR), layer).values()]
        : [];
      setWarnings((shown) => (shown.join("\n") === found.join("\n") ? shown : found));
    };
    check();
    document.addEventListener(TEMPLATE_RENDERED_EVENT, check);
    return () => document.removeEventListener(TEMPLATE_RENDERED_EVENT, check);
  }, [css]);
  return warnings;
};

/**
 * What the validator would say about each layer's HTML, as a scene that shows in 2.5D, as the renderer plays it, with
 * the game's own warnings about the interaction layer as it plays, unless the validator already says the same.
 */
const useLayerMessages = (html: SceneHtml, css: string) => {
  const stacking = useStackingWarnings(css);
  return useMemo(() => {
    const messages = { background: NO_MESSAGES, interaction: NO_MESSAGES, overlay: NO_MESSAGES };
    for (const [layer] of LAYERS) messages[layer] = templateMessages(html[layer], true, layer);
    const { problems, warnings } = messages.interaction;
    const played = stacking.filter((warning) => !problems.includes(warning) && !warnings.includes(warning));
    messages.interaction = { problems, warnings: [...warnings, ...played] };
    return messages;
  }, [html, stacking]);
};

/**
 * A split screen for game authors: a scene's HTML for each layer, CSS, rules and starting state, and weather, on the
 * left in tabs, each with what the validator would say about it, and the scene on the right, rendered in 2.5D with the
 * mouse as feet (or the chosen camera, which can be calibrated from here, and recorded).
 */
export default function SceneRenderer() {
  const [html, setHtml] = useState(STARTER_SCENE);
  const [css, setCss] = useState("");
  const [rulesText, setRulesText] = useState("");
  const rendered = useSettled(html);
  const renderedCss = useSettled(css);
  const { rules, problem } = useSceneRules(useSettled(rulesText), rendered);
  const layerMessages = useLayerMessages(rendered, renderedCss);
  const [switches, setSwitches] = useState(NO_SWITCHES);
  const { weather, picker } = useWeatherPicker();
  const [cameraChoice, setCameraChoice] = useState<CameraChoice>();
  const edited =
    LAYERS.some(([layer]) => html[layer] !== STARTER_SCENE[layer]) ||
    css !== "" ||
    rulesText !== "" ||
    weather.length > 0;
  useLeaveWarning(edited);
  const editor = textEditor(switches.wrap);

  return (
    <div style={{ display: "flex", height: "100dvh" }}>
      <div className="scene-editor-column">
        <SwitchBoxes switches={switches} onChange={setSwitches}>
          {switches.camera && <SceneRendererCamera edited={edited} onChange={setCameraChoice} />}
        </SwitchBoxes>
        <Tabs
          className="scene-editor"
          useHash={false}
          keepMounted
          tabs={[
            ...LAYERS.map(([layer, name]) =>
              checkedTab(
                name,
                "HTML",
                editor(`${name} HTML`, html[layer], (value) => setHtml((all) => ({ ...all, [layer]: value }))),
                layerMessages[layer],
              ),
            ),
            { id: "css", label: "Stylesheet (CSS)", content: editor("Scene CSS", css, setCss) },
            checkedTab("Rules", "JSON", editor("Scene rules", rulesText, setRulesText), rulesMessages(problem)),
            { id: "weather", label: "Weather", content: picker },
          ]}
        />
      </div>
      <ScenePreview
        html={rendered}
        css={renderedCss}
        rules={rules}
        weather={weather}
        switches={switches}
        cameraChoice={cameraChoice}
      />
    </div>
  );
}

/** A tab's problems and warnings, under its editor. */
function Messages({ label, messages: { problems, warnings } }: { label: string; messages: TemplateMessages }) {
  return (
    <ul className="scene-messages" aria-label={label} style={{ margin: 0, paddingLeft: "1.2em" }}>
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
 * The layers' HTML played as a game's only scene, with its rules, the floor outlined if asked; each change to any of them, or
 * to a switch or the camera, starts it afresh. The CSS is a stylesheet beside it, so a change to that restyles the scene as it plays.
 */
function ScenePreview({
  html,
  css,
  rules,
  weather,
  switches: { showFloor, defaultFloor, camera },
  cameraChoice,
}: {
  html: SceneHtml;
  css: string;
  rules: SceneRules;
  weather: GameWeatherData[];
  switches: Switches;
  cameraChoice: CameraChoice | undefined;
}) {
  const repository = useMemo(
    () => sceneRendererRepository(html, { ...rules, camera, weather }),
    [html, rules, camera, weather],
  );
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
              <GameStateProvider key={JSON.stringify([showFloor, defaultFloor, cameraChoice, repository])}>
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
