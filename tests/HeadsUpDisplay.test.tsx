import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { useState, type ReactNode } from "react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import HeadsUpDisplay from "../src/components/core/HeadsUpDisplay";
import { completeChallenge } from "../src/components/core/logic/GameStateUtils";
import { createBlankGameState, type GameState } from "../src/entities/state/GameState";
import { GameDataContext } from "../src/providers/GameDataContext";
import { GameStateContext } from "../src/providers/GameStateContext";
import { Recorder } from "../src/debug/Recorder";
import { RecorderContext } from "../src/debug/RecorderContext";
import { DEFAULT_APP_CONFIG } from "../src/config/AppConfig";
import { usePlayTest } from "../src/components/core/PlayTestContext";
import PlayTestProvider from "../src/components/core/PlayTestProvider";
import { AppConfigContext } from "../src/providers/AppConfigContext";
import useAppConfig from "../src/providers/AppConfigHook";
import { FakeVideo } from "./data/FakeVideo";
import { simpleGameData } from "./data/SampleGameState";

/** The router and loaded game the HUD runs in; the route shows where Go to navigated. */
const InGame = ({ gameState, children }: { gameState: GameState; children: ReactNode }) => (
  <MemoryRouter initialEntries={["/game/hud-game/play"]}>
    <GameDataContext.Provider
      value={{
        gameData: gameState.gameData,
        gameId: "hud-game",
        gameBase: undefined,
        resources: {},
        expressions: new Map(),
      }}
    >
      {children}
      <Routes>
        <Route path="*" element={<RoutePath />} />
      </Routes>
    </GameDataContext.Provider>
  </MemoryRouter>
);

/** Prints the current route. */
const RoutePath = () => <p data-testid="route">{useLocation().pathname}</p>;

/** Holds the state the HUD changes, and prints the part of it the HUD controls. */
const Harness = ({ initial }: { initial: GameState }) => {
  const [gameState, setGameState] = useState(initial);
  return (
    <InGame gameState={gameState}>
      <GameStateContext.Provider value={{ gameState, setGameState }}>
        <HeadsUpDisplay debug={false} />
        <output data-testid="current">{JSON.stringify(gameState.current)}</output>
        <output data-testid="stages">
          {JSON.stringify(gameState.stages.map((stage) => stage.challengeStates.map((c) => c.succeeded)))}
        </output>
        <output data-testid="focus">{JSON.stringify(gameState.session.focusedChallenge)}</output>
      </GameStateContext.Provider>
    </InGame>
  );
};

/** The title screen, a stage open, or the stages overview, in a game that has a title scene. */
const titleState = createBlankGameState(simpleGameData);
const stageState: GameState = {
  ...titleState,
  current: { stageId: "stage-1", overviewScene: "game-overview-stages" },
};
const overviewState: GameState = {
  ...titleState,
  current: { stageId: null, overviewScene: "game-overview-stages" },
};

const current = () => JSON.parse(screen.getByTestId("current").textContent!);

/** What the document reports as its fullscreen element, as the browser would. */
let fullscreenElement: Element | null = null;

/** Makes the document report the given fullscreen element, firing the change event as the browser does. */
const setFullscreenElement = (element: Element | null) => {
  fullscreenElement = element;
  document.dispatchEvent(new Event("fullscreenchange"));
};

/** Mocks the fullscreen API, so a button press reports success and fires the change event. */
const mockFullscreen = () => {
  fullscreenElement = null;
  Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => true });
  Object.defineProperty(document, "fullscreenElement", { configurable: true, get: () => fullscreenElement });
  const requestFullscreen = vi.fn(() => {
    setFullscreenElement(document.documentElement);
    return Promise.resolve();
  });
  const exitFullscreen = vi.fn(() => {
    setFullscreenElement(null);
    return Promise.resolve();
  });
  Object.defineProperty(document.documentElement, "requestFullscreen", {
    configurable: true,
    value: requestFullscreen,
  });
  Object.defineProperty(document, "exitFullscreen", { configurable: true, value: exitFullscreen });
  return { requestFullscreen, exitFullscreen };
};

/** Answers the HUD's confirmations: yes, unless told otherwise. */
const confirming = (answer = true) => vi.spyOn(window, "confirm").mockReturnValue(answer);

describe("HeadsUpDisplay", () => {
  afterEach(() => {
    fullscreenElement = null;
    for (const key of ["fullscreenEnabled", "fullscreenElement", "exitFullscreen"]) {
      Reflect.deleteProperty(document, key);
    }
    Reflect.deleteProperty(document.documentElement, "requestFullscreen");
    vi.restoreAllMocks();
  });

  it("closes a stage back to the overview, after asking", () => {
    const confirm = confirming();
    render(<Harness initial={stageState} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(confirm).toHaveBeenCalledWith("Close this stage?");
    expect(current()).toEqual({ stageId: null, overviewScene: "game-overview-stages" });
  });

  it("closes a challenge picked in a stage of several back to its stage", () => {
    confirming();
    const focused: GameState = {
      ...titleState,
      current: { stageId: "stage-2", overviewScene: "game-overview-stages" },
      session: { ...titleState.session, focusedChallenge: { stageId: "stage-2", challengeId: "stage-2-challenge-2" } },
    };
    render(<Harness initial={focused} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(current().stageId).toBe("stage-2");
    expect(screen.getByTestId("focus")).toHaveTextContent("null");
  });

  it("closes the overview out to the game's landing page", () => {
    const confirm = confirming();
    render(<Harness initial={overviewState} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(confirm).toHaveBeenCalledWith("Close this game?");
    expect(screen.getByTestId("route")).toHaveTextContent("/game/hud-game");
  });

  it("gives every icon button a tooltip saying what it does", () => {
    render(<Harness initial={stageState} />);
    const icons = [...document.querySelectorAll("#hud-left > button, #hud-right > button")];
    expect(icons.length).toBeGreaterThanOrEqual(4);
    icons.forEach((icon) => expect(icon.getAttribute("title")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Close" })).toHaveAttribute("title", "Close this stage");
  });

  it("stays put when the close is cancelled", () => {
    confirming(false);
    render(<Harness initial={stageState} />);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(current().stageId).toBe("stage-1");
  });

  it("offers the fullscreen toggle on the title screen, where no other button applies", () => {
    render(<Harness initial={titleState} />);
    expect(screen.getByRole("button", { name: "Full screen" })).toHaveAttribute("aria-pressed", "false");
  });

  it("toggles the whole document in and out of fullscreen, following the label", () => {
    const { requestFullscreen, exitFullscreen } = mockFullscreen();
    render(<Harness initial={titleState} />);

    fireEvent.click(screen.getByRole("button", { name: "Full screen" }));
    expect(requestFullscreen).toHaveBeenCalledOnce();
    const exit = screen.getByRole("button", { name: "Exit full screen" });
    expect(exit).toHaveAttribute("aria-pressed", "true");

    fireEvent.click(exit);
    expect(exitFullscreen).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Full screen" })).toHaveAttribute("aria-pressed", "false");
  });

  it("fills the viewport instead where the browser has no fullscreen, saying how to get the real thing", () => {
    Object.defineProperty(document, "fullscreenEnabled", { configurable: true, get: () => false });
    render(<Harness initial={titleState} />);

    const button = screen.getByRole("button", { name: "Full screen" });
    expect(button).toHaveAttribute("title", expect.stringContaining("Home Screen"));
    fireEvent.click(button);
    expect(document.documentElement).toHaveClass("fills-viewport");
    fireEvent.click(screen.getByRole("button", { name: "Exit full screen" }));
    expect(document.documentElement).not.toHaveClass("fills-viewport");
  });

  it("follows a fullscreen change the browser makes itself", () => {
    mockFullscreen();
    render(<Harness initial={titleState} />);

    act(() => setFullscreenElement(document.documentElement));
    expect(screen.getByRole("button", { name: "Exit full screen" })).toBeInTheDocument();
  });
});

/** Opens the HUD's menu, if it isn't open. */
const openMenu = () => {
  const menu = screen.getByRole("button", { name: "Menu" });
  if (menu.getAttribute("aria-expanded") !== "true") fireEvent.click(menu);
};

describe("HeadsUpDisplay scenes", () => {
  afterEach(() => vi.restoreAllMocks());

  /** Picks a scene by its label, and presses a button. */
  const pick = (label: string, button: string) => {
    openMenu();
    const select = screen.getByRole("combobox", { name: "Pick a scene" });
    const option = within(select).getByRole<HTMLOptionElement>("option", { name: label });
    fireEvent.change(select, { target: { value: option.value } });
    fireEvent.click(screen.getByRole("button", { name: button }));
  };

  it("goes to a stage, a challenge, and back to the title, asking first, and closes the menu", () => {
    const confirm = confirming();
    render(<Harness initial={titleState} />);
    pick("Stage 1", "Go to scene");
    expect(confirm).toHaveBeenCalledWith("Go to Stage 1?");
    expect(current().stageId).toBe("stage-1");
    expect(screen.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false");
    pick("Challenge 1.1", "Go to scene");
    expect(JSON.parse(screen.getByTestId("focus").textContent!)).toEqual({
      stageId: "stage-1",
      challengeId: "stage-1-challenge-1",
    });
    pick("Title: Simple Game", "Go to scene");
    expect(current()).toEqual({ stageId: null, overviewScene: "game-overview-title" });
  });

  /** The scene the list shows. */
  const shown = () =>
    within(screen.getByRole("combobox", { name: "Pick a scene" })).getByRole<HTMLOptionElement>("option", {
      selected: true,
    }).textContent;

  it("shows the scene the game is in, not the title", () => {
    render(<Harness initial={stageState} />);
    openMenu();
    expect(shown()).toBe("Stage 1");
  });

  it("keeps the operator's pick until the game moves on, then shows where it is", () => {
    confirming();
    render(<Harness initial={stageState} />);
    openMenu();
    const select = screen.getByRole("combobox", { name: "Pick a scene" });
    const option = within(select).getByRole<HTMLOptionElement>("option", { name: /Challenge 1\.1/ });
    fireEvent.change(select, { target: { value: option.value } });
    expect(shown()).toMatch(/Challenge 1\.1/);
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    openMenu();
    // This game has no stages overview to show, so the list falls back to its first scene
    expect(shown()).toBe("Title: Simple Game");
  });

  it("won't pick a locked stage once locked scenes are disallowed", () => {
    render(<Harness initial={titleState} />);
    openMenu();
    fireEvent.click(screen.getByRole("checkbox", { name: "Allow locked scenes" }));
    expect(screen.getByRole("option", { name: "🔒 Stage 2" })).toBeDisabled();
  });

  it("goes to a locked stage, as locked scenes are allowed at first", () => {
    confirming();
    render(<Harness initial={titleState} />);
    openMenu();
    expect(screen.getByRole("checkbox", { name: "Allow locked scenes" })).toBeChecked();
    expect(screen.getByRole("option", { name: "🔒 Stage 2" })).toBeEnabled();
    pick("🔒 Stage 2", "Go to scene");
    expect(current().stageId).toBe(simpleGameData.stages[1].id);
  });

  it("resets only a scene with something solved, which it can't go to", () => {
    confirming();
    const stageId = simpleGameData.stages[0].id;
    const challengeId = simpleGameData.stages[0].challenges[0].id;
    render(<Harness initial={completeChallenge(titleState, stageId, challengeId)} />);
    openMenu();
    const select = screen.getByRole("combobox", { name: "Pick a scene" });
    fireEvent.change(select, {
      target: { value: within(select).getByRole<HTMLOptionElement>("option", { name: "Title: Simple Game" }).value },
    });
    expect(screen.getByRole("button", { name: "Reset" })).toBeDisabled();
    pick("✓ Challenge 1.1", "Reset");
    expect(JSON.parse(screen.getByTestId("stages").textContent!)[0][0]).toBe(false);
  });

  it("offers no camera in a game that doesn't use one", () => {
    render(<Harness initial={titleState} />);
    openMenu();
    expect(screen.queryByRole("group", { name: "Camera" })).toBeNull();
  });

  it("offers the camera in a game that uses one", async () => {
    const cameraGame = {
      ...simpleGameData,
      modules: { ...simpleGameData.modules, avatar: { mode: "camera" as const } },
    };
    render(<Harness initial={createBlankGameState(cameraGame)} />);
    openMenu();
    await act(() => Promise.resolve()); // the camera listing settles
    expect(screen.getByRole("group", { name: "Camera" })).toBeInTheDocument();
  });

  it("offers the camera while playing without one, so the operator can switch back", async () => {
    const optionalCameraGame = {
      ...simpleGameData,
      modules: { ...simpleGameData.modules, avatar: { mode: "camera" as const, fallback: "mouse" as const } },
    };
    render(
      <AppConfigContext.Provider value={{ ...DEFAULT_APP_CONFIG, noCamera: true }}>
        <Harness initial={createBlankGameState(optionalCameraGame)} />
      </AppConfigContext.Provider>,
    );
    openMenu();
    await act(() => Promise.resolve()); // the camera listing settles
    expect(within(screen.getByRole("group", { name: "Camera" })).getByRole("combobox")).toHaveValue("none");
  });

  it("returns to the catalogue or the landing page from the actions panel, after asking", () => {
    confirming();
    render(<Harness initial={titleState} />);
    openMenu();
    expect(within(screen.getByRole("group", { name: "Actions" })).getAllByRole("button")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Return to games catalog" }));
    expect(screen.getByTestId("route")).toHaveTextContent(/^\/$/);
    fireEvent.click(screen.getByRole("button", { name: "Return to landing page" }));
    expect(screen.getByTestId("route")).toHaveTextContent("/game/hud-game");
  });
});

describe("HeadsUpDisplay keyword", () => {
  const renderHud = (onKeyword?: (keyword: string) => void) =>
    render(
      <InGame gameState={titleState}>
        <GameStateContext.Provider value={{ gameState: titleState, setGameState: () => {} }}>
          <HeadsUpDisplay debug={false} onKeyword={onKeyword} />
        </GameStateContext.Provider>
      </InGame>,
    );
  const typing = () => document.querySelector("output.hud-typing");

  it("orders the panels with the notes first and the actions last", () => {
    renderHud(() => {});
    openMenu();
    expect(screen.getAllByRole("group").map((panel) => panel.getAttribute("aria-label"))).toEqual([
      "Operator notes",
      "Scenes",
      "Keyword",
      "Clue scrolls",
      "Feedback",
      "Switches",
      "Actions",
    ]);
  });

  it("submits the keyword typed, trimmed, and clears the box", () => {
    const onKeyword = vi.fn();
    renderHud(onKeyword);
    openMenu();
    const box = screen.getByRole("textbox", { name: "Keyword" });
    expect(screen.getByRole("button", { name: "Submit" })).toBeDisabled();
    fireEvent.change(box, { target: { value: " frost " } });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(onKeyword).toHaveBeenCalledWith("frost");
    expect(box).toHaveValue("");
  });

  it("shows the typing over the game while Show typing is checked, as it is at first, even with the menu closed", () => {
    renderHud(() => {});
    openMenu();
    expect(screen.getByRole("checkbox", { name: "Show typing" })).toBeChecked();
    fireEvent.change(screen.getByRole("textbox", { name: "Keyword" }), { target: { value: "SNOW" } });
    expect(typing()).toHaveTextContent("SNOW");
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(typing()).toHaveTextContent("SNOW");
    openMenu();
    fireEvent.click(screen.getByRole("checkbox", { name: "Show typing" }));
    expect(typing()).toBeNull();
  });

  it("offers no keyword entry without somewhere to send it", () => {
    renderHud();
    openMenu();
    expect(screen.queryByRole("textbox", { name: "Keyword" })).toBeNull();
  });
});

describe("HeadsUpDisplay debug checkbox, in the menu", () => {
  /** The HUD over the title screen, with the debug aids as given. */
  const renderHud = (debug: boolean, onToggleDebug?: () => void) =>
    render(
      <InGame gameState={titleState}>
        <GameStateContext.Provider value={{ gameState: titleState, setGameState: () => {} }}>
          <HeadsUpDisplay debug={debug} onToggleDebug={onToggleDebug} />
        </GameStateContext.Provider>
      </InGame>,
    );

  it("shows whether the debug aids are on, and switches them", () => {
    const onToggleDebug = vi.fn();
    const { unmount } = renderHud(false, onToggleDebug);
    openMenu();
    expect(screen.getByRole("checkbox", { name: "Debug mode" })).not.toBeChecked();
    fireEvent.click(screen.getByRole("checkbox", { name: "Debug mode" }));
    expect(onToggleDebug).toHaveBeenCalledOnce();
    unmount();
    renderHud(true, () => {});
    openMenu();
    expect(screen.getByRole("checkbox", { name: "Debug mode" })).toBeChecked();
  });

  it("offers no debug checkbox without a way to switch it", () => {
    renderHud(false);
    openMenu();
    expect(screen.queryByRole("checkbox", { name: "Debug mode" })).toBeNull();
  });

  it("switches reduced flashing", () => {
    renderHud(false);
    openMenu();
    const flashing = screen.getByRole("checkbox", { name: "Reduce flashing" });
    const was = (flashing as HTMLInputElement).checked;
    fireEvent.click(flashing);
    expect(screen.getByRole("checkbox", { name: "Reduce flashing" })).toHaveProperty("checked", !was);
    fireEvent.click(screen.getByRole("checkbox", { name: "Reduce flashing" }));
  });

  it("shows no frame rate, which the vision stats readout shows instead", () => {
    renderHud(true, () => {});
    openMenu();
    expect(screen.queryByText(/fps/)).toBeNull();
  });
});

describe("HeadsUpDisplay recording, in the menu under Debug mode", () => {
  /** The HUD, menu open, with a recorder that has a camera to record, or none. */
  const renderHud = (debug: boolean, withCamera = true, countdownMs = 0) => {
    const recorder = new Recorder({ maxMs: 60_000, countdownMs });
    if (withCamera)
      recorder.setSource({ video: () => new FakeVideo(), describe: () => ({ config: DEFAULT_APP_CONFIG }) });
    render(
      <InGame gameState={titleState}>
        <GameStateContext.Provider value={{ gameState: titleState, setGameState: () => {} }}>
          <RecorderContext.Provider value={recorder}>
            <HeadsUpDisplay debug={debug} onToggleDebug={() => {}} />
          </RecorderContext.Provider>
        </GameStateContext.Provider>
      </InGame>,
    );
    openMenu();
  };

  it("offers to record only while Debug mode is on in a game with a camera", () => {
    renderHud(false);
    expect(screen.queryByRole("button", { name: "Record" })).toBeNull();
    cleanup();
    renderHud(true, false);
    expect(screen.queryByRole("button", { name: "Record" })).toBeNull();
    cleanup();
    renderHud(true);
    expect(screen.getByRole("button", { name: "Record" })).toBeEnabled();
  });

  it("puts Record just below the Debug mode checkbox, not in the top-right bar", () => {
    renderHud(true);
    const switches = within(screen.getByRole("group", { name: "Switches" }));
    const debug = switches.getByRole("checkbox", { name: "Debug mode" });
    const record = switches.getByRole("button", { name: "Record" });
    const flashing = switches.getByRole("checkbox", { name: "Reduce flashing" });
    expect(debug.compareDocumentPosition(record) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(record.compareDocumentPosition(flashing) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector("#hud-right")!.textContent).not.toContain("Record");
  });

  it("shows it's recording, then offers the recording to download once stopped", async () => {
    renderHud(true);
    // Recording starts once any screen sharing has been asked for
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Record" })));
    expect(screen.getByRole("status")).toHaveTextContent("Recording 0:00");
    expect(screen.queryByRole("button", { name: "Download" })).toBeNull();

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Stop" })));
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByRole("button", { name: "Download" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Record" })).toBeVisible();
  });

  it("shows a recording indicator at the top of the game while recording, whose button stops it", async () => {
    renderHud(true);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Record" })));
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(document.querySelector(".recording-indicator")).toHaveTextContent("Recording 0s");
    const stop = screen.getByRole("button", { name: "Stop recording" });
    expect(stop).toHaveAttribute("title", "Stop recording");
    await act(async () => fireEvent.click(stop));
    expect(document.querySelector(".recording-indicator")).toBeNull();
    openMenu();
    expect(screen.getByRole("button", { name: "Download" })).toBeVisible();
  });

  it("counts down, large over the scene, before it records, even with the menu closed", async () => {
    renderHud(true, true, 3000);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Record" })));
    expect(screen.getByText("Recording in 3…")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(document.querySelector("output.recording-countdown")).toHaveTextContent("3");

    openMenu();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Stop" })));
    expect(document.querySelector("output.recording-countdown")).toBeNull();
    expect(screen.getByRole("button", { name: "Record" })).toBeVisible();
  });
});

describe("play-test settings", () => {
  afterEach(() => vi.restoreAllMocks());

  /** What the game beneath the HUD sees: the settings in force through the app config. */
  const Probe = () => {
    const { debug, playerScale, motionGain } = useAppConfig();
    const { skipResets } = useAppConfig();
    return (
      <>
        <output data-testid="config">{JSON.stringify({ debug, playerScale, motionGain })}</output>
        <output data-testid="skipping">{String(skipResets)}</output>
      </>
    );
  };
  /** A game whose config started with the query's player size, playing with the HUD and its play-test settings. */
  const PlayTesting = () => {
    const playTest = usePlayTest();
    return (
      <PlayTestProvider playTest={playTest}>
        <HeadsUpDisplay debug={playTest.settings.debug} onToggleDebug={playTest.toggleDebug} />
        <Probe />
      </PlayTestProvider>
    );
  };
  const renderPlayTest = () =>
    render(
      <InGame gameState={titleState}>
        <GameStateContext.Provider value={{ gameState: titleState, setGameState: () => {} }}>
          <AppConfigContext.Provider value={{ ...DEFAULT_APP_CONFIG, playerScale: 0.5 }}>
            <PlayTesting />
          </AppConfigContext.Provider>
        </GameStateContext.Provider>
      </InGame>,
    );
  const config = () => JSON.parse(screen.getByTestId("config").textContent!) as Record<string, unknown>;
  const skipping = () => screen.getByTestId("skipping").textContent === "true";

  it("changes player scale and motion gain for the game at once, refusing values out of range", () => {
    renderPlayTest();
    openMenu();
    expect(screen.getByLabelText("Player scale")).toHaveValue(0.5);
    fireEvent.change(screen.getByLabelText("Player scale"), { target: { value: "0.8" } });
    fireEvent.change(screen.getByLabelText("Motion gain"), { target: { value: "2" } });
    expect(config()).toMatchObject({ playerScale: 0.8, motionGain: 2 });
    fireEvent.change(screen.getByLabelText("Motion gain"), { target: { value: "9" } });
    expect(screen.getByLabelText("Motion gain")).toHaveAttribute("aria-invalid", "true");
    expect(config()).toMatchObject({ motionGain: 2 });
  });

  it("switches skipping reset scenes for the game, and resets it with the rest", () => {
    renderPlayTest();
    openMenu();
    confirming();
    fireEvent.click(screen.getByRole("checkbox", { name: "Skip resets" }));
    expect(skipping()).toBe(true);
    expect(screen.getByRole("checkbox", { name: "Skip resets" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Reset settings" }));
    expect(skipping()).toBe(false);
  });

  it("resets debug, player scale and motion gain to what the game started with, after asking", () => {
    const confirm = confirming();
    renderPlayTest();
    openMenu();
    fireEvent.change(screen.getByLabelText("Player scale"), { target: { value: "1.5" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Debug mode" }));
    expect(config()).toMatchObject({ debug: true, playerScale: 1.5 });
    fireEvent.click(screen.getByRole("button", { name: "Reset settings" }));
    expect(confirm).toHaveBeenCalledWith("Reset the settings?");
    expect(config()).toEqual({
      debug: DEFAULT_APP_CONFIG.debug,
      playerScale: 0.5,
      motionGain: DEFAULT_APP_CONFIG.motionGain,
    });
    expect(screen.getByLabelText("Player scale")).toHaveValue(0.5);
  });
});

describe("HeadsUpDisplay pop-out", () => {
  /** A real window to stand in for the pop-out: an iframe's, whose `closed` the test sets and `close` records. */
  const fakeWindow = () => {
    const frame = document.createElement("iframe");
    document.body.append(frame);
    const win = frame.contentWindow!;
    const state = { closed: false };
    Object.defineProperty(win, "closed", { configurable: true, get: () => state.closed });
    const close = vi.spyOn(win, "close").mockImplementation(() => {
      state.closed = true;
    });
    return { win, close, state };
  };
  afterEach(() => {
    vi.restoreAllMocks();
    document.querySelectorAll("iframe").forEach((frame) => frame.remove());
  });

  it("keeps the menu in the game, and says so, when the browser blocks the window", () => {
    vi.spyOn(window, "open").mockReturnValue(null);
    const alert = vi.spyOn(window, "alert").mockImplementation(() => {});
    render(<Harness initial={titleState} />);
    fireEvent.click(screen.getByRole("button", { name: "Pop out" }));
    expect(alert).toHaveBeenCalledOnce();
    expect(screen.getByRole("button", { name: "Menu" })).toBeVisible();
  });

  it("moves the menu to the window once it opens, hiding the buttons until it closes", () => {
    const { win } = fakeWindow();
    vi.spyOn(window, "open").mockReturnValue(win);
    render(<Harness initial={titleState} />);
    fireEvent.click(screen.getByRole("button", { name: "Pop out" }));

    const popped = within(win.document.body);
    expect(popped.getByRole("combobox", { name: "Pick a scene" })).toBeInTheDocument();
    expect(win.document.title).toBe("Simple Game: menu");
    expect(screen.queryByRole("button", { name: "Menu" })).toBeNull();
    expect(screen.queryByRole("combobox", { name: "Pick a scene" })).toBeNull();

    act(() => win.dispatchEvent(new Event("pagehide")));
    expect(screen.getByRole("button", { name: "Menu" })).toBeVisible();
    expect(popped.queryByRole("combobox", { name: "Pick a scene" })).toBeNull();
  });

  it("brings the buttons back once the window is found closed", () => {
    vi.useFakeTimers();
    try {
      const { win, state } = fakeWindow();
      vi.spyOn(window, "open").mockReturnValue(win);
      render(<Harness initial={titleState} />);
      fireEvent.click(screen.getByRole("button", { name: "Pop out" }));
      state.closed = true;
      act(() => vi.advanceTimersByTime(1000));
      expect(screen.getByRole("button", { name: "Menu" })).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it("drives the game from the window, asking there", () => {
    const { win } = fakeWindow();
    const asked = vi.spyOn(win, "confirm").mockReturnValue(true);
    vi.spyOn(win.document, "hasFocus").mockReturnValue(true);
    vi.spyOn(window, "open").mockReturnValue(win);
    render(<Harness initial={titleState} />);
    fireEvent.click(screen.getByRole("button", { name: "Pop out" }));
    const popped = within(win.document.body);
    const select = popped.getByRole("combobox", { name: "Pick a scene" });
    const option = within(select).getByRole<HTMLOptionElement>("option", { name: "Stage 1" });
    fireEvent.change(select, { target: { value: option.value } });
    fireEvent.click(popped.getByRole("button", { name: "Go to scene" }));
    expect(asked).toHaveBeenCalledWith("Go to Stage 1?");
    expect(current().stageId).toBe("stage-1");
  });

  it("closes the window with the game", () => {
    const { win, close } = fakeWindow();
    vi.spyOn(window, "open").mockReturnValue(win);
    const { unmount } = render(<Harness initial={titleState} />);
    fireEvent.click(screen.getByRole("button", { name: "Pop out" }));
    unmount();
    expect(close).toHaveBeenCalled();
  });
});

describe("HeadsUpDisplay game controls", () => {
  /** The HUD over a state it can change, with a keyword entry; prints the effects it queues. */
  const Live = ({ initial }: { initial: GameState }) => {
    const [gameState, setGameState] = useState(initial);
    return (
      <InGame gameState={gameState}>
        <GameStateContext.Provider value={{ gameState, setGameState }}>
          <HeadsUpDisplay debug={false} onKeyword={() => {}} />
          <output data-testid="stages">
            {JSON.stringify(gameState.stages.map((stage) => stage.challengeStates.map((c) => c.succeeded)))}
          </output>
          <output data-testid="effects">{JSON.stringify(gameState.session.effects.map(({ effect }) => effect))}</output>
        </GameStateContext.Provider>
      </InGame>
    );
  };
  const withSounds: GameState = {
    ...overviewState,
    gameData: {
      ...simpleGameData,
      resources: {
        chime: { type: "local", target: "sounds/chime.mp3" },
        logo: { type: "local", target: "images/logo.png" },
      },
    },
  };
  const effects = () => JSON.parse(screen.getByTestId("effects").textContent!);

  it("offers Complete challenge only with an unsolved challenge on screen, and completes it", () => {
    render(<Live initial={overviewState} />);
    openMenu();
    expect(screen.queryByRole("button", { name: "Complete challenge" })).toBeNull();
    cleanup();

    render(<Live initial={stageState} />);
    openMenu();
    fireEvent.click(screen.getByRole("button", { name: "Complete challenge" }));
    expect(JSON.parse(screen.getByTestId("stages").textContent!)).toEqual([[true], [false, false], [false]]);
    // The game moves on to the next stage's challenge, which can then be completed in turn
    fireEvent.click(screen.getByRole("button", { name: "Complete challenge" }));
    expect(JSON.parse(screen.getByTestId("stages").textContent!)[1]).toContain(true);
  });

  it("rewards every player with the chosen animation, once one is chosen", () => {
    render(<Live initial={withSounds} />);
    openMenu();
    const reward = screen.getByRole("button", { name: "Reward players" });
    expect(reward).toBeDisabled();
    fireEvent.change(screen.getByRole("combobox", { name: "Reward" }), { target: { value: "fireworks" } });
    fireEvent.click(reward);
    expect(effects()).toEqual([{ reward: { animation: "fireworks" }, players: "all" }]);
  });

  it("lists only sound resources, and plays the chosen one", () => {
    render(<Live initial={withSounds} />);
    openMenu();
    const sounds = within(screen.getByRole("combobox", { name: "Sound" }))
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(sounds).toEqual(["Sound...", "chime"]);
    fireEvent.change(screen.getByRole("combobox", { name: "Sound" }), { target: { value: "chime" } });
    fireEvent.click(screen.getByRole("button", { name: "Play sound" }));
    expect(effects()).toEqual([{ sound: "chime" }]);
  });
});
