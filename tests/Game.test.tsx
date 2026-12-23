import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import type { GameData } from "../src/entities/data/GameData";
import type { GameAction, GameRule } from "../src/entities/data/scenes/GameSceneData";
import { useGameState } from "../src/providers/GameStateHook";
import Game from "../src/components/core/Game";
import type GameLayersLayout from "../src/components/core/layout/GameLayersLayout";
import { completeChallenge, startSceneRuns } from "../src/components/core/logic/GameStateUtils";
import { createBlankGameState, type GameState } from "../src/entities/state/GameState";
import type { ManualTriggerControls } from "../src/components/core/ManualTriggersHook";
import { saveGameState } from "../src/entities/state/GameStateStorage";
import { loadCameraChoice } from "../src/components/camera/CameraChoice";
import { cameraKeyOf, saveFloorSize } from "../src/components/camera/FloorCalibration";
import { SMALL_GAME_ID, smallGame, smallRepository } from "./data/SmallGame";
import GameProviders from "./helpers/GameProviders";
import { stubMediaPlayback } from "./helpers/media";
import { setReducedMotion } from "./helpers/motion";
import { FakeWakeLockSentinel, stubWakeLock } from "./helpers/wakeLock";

const { rewardSpy, useRewardSpy } = vi.hoisted(() => {
  const rewardSpy = vi.fn(() => Promise.resolve());
  return {
    rewardSpy,
    useRewardSpy: vi.fn<(target: string, animation: string, config?: object) => object>(() => ({
      reward: rewardSpy,
      isAnimating: false,
    })),
  };
});
vi.mock("partycles", () => ({ useReward: useRewardSpy }));

/** The props each render gave the layout, and the manual triggers and state it saw, so tests can drive them. */
const { receivedLayout, seen } = vi.hoisted(() => ({
  receivedLayout: [] as ComponentProps<typeof GameLayersLayout>[],
  seen: {} as { manualTriggers?: ManualTriggerControls; gameState?: GameState },
}));

// Records the layout's props while rendering the real layout, leaving its behaviour intact
vi.mock("../src/components/core/layout/GameLayersLayout", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/components/core/layout/GameLayersLayout")>();
  const { useContext } = await import("react");
  const { ManualTriggersContext } = await import("../src/components/core/ManualTriggersHook");
  const { useGameState: useLiveState } = await import("../src/providers/GameStateHook");
  const ActualLayout = actual.default;
  const RecordingLayout = (props: ComponentProps<typeof ActualLayout>) => {
    receivedLayout.push(props);
    seen.manualTriggers = useContext(ManualTriggersContext);
    seen.gameState = useLiveState().gameState;
    return <ActualLayout {...props} />;
  };
  return { ...actual, default: RecordingLayout };
});

let playback: ReturnType<typeof stubMediaPlayback>;
const wakeLockRestores: (() => void)[] = [];
beforeEach(() => {
  playback = stubMediaPlayback();
  rewardSpy.mockClear();
  receivedLayout.length = 0;
});
afterEach(() => {
  cleanup(); // unmounted while playback is still stubbed, as music pauses on its way out
  wakeLockRestores.forEach((restore) => restore());
  wakeLockRestores.length = 0;
  vi.restoreAllMocks();
  document.head.querySelectorAll('link[rel="stylesheet"]').forEach((link) => link.remove());
});

const renderGame = () =>
  render(
    <GameProviders repository={smallRepository} gameId={SMALL_GAME_ID}>
      <Game />
    </GameProviders>,
  );

/** Opens a stage from the stages overview by clicking its link. */
const enterStage = async (n: 1 | 2) => {
  fireEvent.click(await screen.findByText(`Stage ${n}`));
  return await screen.findByText(`Question for stage-${n}`);
};

const answer = (text: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value: text } });

/** Adds markup to the small game's overview, keeping the stage links its rules watch. */
const addToOverview = (data: GameData, markup: string): void => {
  const { component } = data.scenes[0];
  if (component.type !== "template") throw new Error("the small game's overview is a template");
  component.interactionTemplate = {
    sourceType: "embedded",
    content: `${component.interactionTemplate?.content ?? ""}${markup}`,
  };
};

describe("Game", () => {
  it("shows the stages overview first, when the game has no title scene", async () => {
    renderGame();
    expect(await screen.findByText("Small Game")).toBeInTheDocument();
    expect(screen.getByText("Stage 1")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("enters the stage whose link is clicked, showing its challenge", async () => {
    renderGame();
    await enterStage(1);
    expect(screen.getByRole("textbox")).toBeInTheDocument();
    expect(screen.getByText("Your answer")).toBeInTheDocument();
  });

  it("gives the layout a new scene key when the scene changes", async () => {
    renderGame();
    await screen.findByText("Small Game");
    const overviewKey = receivedLayout.at(-1)!.sceneKey;
    await enterStage(1);
    expect(receivedLayout.at(-1)!.sceneKey).not.toBe(overviewKey);
  });

  it("does not enter a locked stage", async () => {
    renderGame();
    fireEvent.click(await screen.findByText("Stage 2"));
    expect(screen.queryByText("Question for stage-2")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("keeps the player in the challenge, with no completion, while the answer is wrong", async () => {
    renderGame();
    await enterStage(1);
    answer("rhubarb");
    expect(screen.getByText("Question for stage-1")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toBeEnabled();
  });

  it("solves the challenge on screen with a keyword typed in the HUD, and ignores a wrong one", async () => {
    renderGame();
    await enterStage(1);
    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    const keyword = screen.getByRole("textbox", { name: "Keyword" });
    fireEvent.change(keyword, { target: { value: "rhubarb" } });
    fireEvent.click(screen.getByRole("button", { name: "Submit" }));
    expect(screen.getByText("Question for stage-1")).toBeInTheDocument();
    expect(keyword).toHaveValue("");

    fireEvent.change(keyword, { target: { value: "Custard" } });
    fireEvent.submit(keyword);
    expect(screen.queryByText("Question for stage-1")).toBeNull();
    expect(await screen.findByText("Stage 2")).toBeInTheDocument();
  });

  it("returns to the stages overview when the right answer is typed, and unlocks the next stage", async () => {
    renderGame();
    await enterStage(1);
    answer("Custard");

    expect(screen.queryByText("Question for stage-1")).toBeNull();
    await enterStage(2);
  });

  it("does not re-enter a completed stage", async () => {
    renderGame();
    await enterStage(1);
    answer("custard");
    fireEvent.click(await screen.findByText("Stage 1"));
    expect(screen.queryByText("Question for stage-1")).toBeNull();
  });
});

describe("Game debug aids", () => {
  const renderWith = (debug: boolean) =>
    render(
      <GameProviders repository={smallRepository} gameId={SMALL_GAME_ID} debug={debug}>
        <Game />
      </GameProviders>,
    );

  it("starts as the config says, and the HUD switches them on and off", async () => {
    renderWith(false);
    await screen.findByText("Small Game");
    expect(document.querySelector("#debug-overlay-container")).toBeNull();
    expect(receivedLayout.at(-1)!.debug).toBe(false);

    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Debug mode" }));
    expect(receivedLayout.at(-1)!.debug).toBe(true);
    expect(document.querySelector("#debug-overlay-container")).not.toBeNull();

    fireEvent.click(screen.getByRole("checkbox", { name: "Debug mode" }));
    expect(document.querySelector("#debug-overlay-container")).toBeNull();
  });

  it("starts on with debug set", async () => {
    renderWith(true);
    fireEvent.click(await screen.findByRole("button", { name: "Menu" }));
    expect(screen.getByRole("checkbox", { name: "Debug mode" })).toBeChecked();
  });
});

describe("Game camera interactions", () => {
  /** A variant of the small game whose first stage opens on a hand wave instead of a click. */
  const handGame: GameData = {
    ...smallGame,
    scenes: smallGame.scenes.map((scene) =>
      scene.purpose === "game-overview-stages"
        ? {
            ...scene,
            component: {
              ...scene.component,
              rules: [
                {
                  on: { interact: ["hand-enter", "mouse-enter"], target: "#stage-link-stage-1" },
                  do: [{ enterStage: "stage-1" }],
                },
                ...(scene.component.rules ?? []).slice(1),
              ],
            },
          }
        : scene,
    ),
  };

  const renderVariant = (game: GameData) =>
    render(
      <GameProviders repository={{ games: { [SMALL_GAME_ID]: game } }} gameId={SMALL_GAME_ID}>
        <Game />
      </GameProviders>,
    );

  /** The camera rules and interaction callback the layout was last given. */
  const cameraRules = () => receivedLayout.at(-1)!.cameraRules!;
  const layoutInteraction = () => receivedLayout.at(-1)!.onPlayerInteraction!;

  it("gives the camera the rules it can fire, without their mouse interactions, and enters the stage one names", async () => {
    renderVariant(handGame);
    await screen.findByText("Small Game");
    expect(cameraRules()).toEqual([
      {
        scope: "overview:game-overview-stages",
        run: 1,
        ruleIndex: 0,
        selector: "#stage-link-stage-1",
        interactions: ["hand-enter"],
        threshold: 1,
        includeCovered: false,
        holdMs: 0,
      },
    ]);

    const [{ scope, ruleIndex }] = cameraRules();
    const element = document.querySelector("#stage-link-stage-1")!;
    act(() => layoutInteraction()({ scope, ruleIndex, element, interaction: "hand-enter", player: 0 }));

    expect(await screen.findByText("Question for stage-1")).toBeInTheDocument();
  });

  it("gives the camera no rules for links that only accept clicks", async () => {
    renderGame();
    await screen.findByText("Small Game");
    expect(cameraRules()).toEqual([]);
  });
});

describe("Game manual triggers", () => {
  const SCOPE = "overview:game-overview-stages";
  const LINK = "#stage-link-stage-1";

  /** The small game, with a manual trigger and a hand override on the overview, counting what fires in its state. */
  const manualGame: GameData = {
    ...smallGame,
    scenes: smallGame.scenes.map((scene) =>
      scene.purpose === "game-overview-stages"
        ? {
            ...scene,
            avatar: { mode: "camera", fallback: "mouse" },
            component: {
              ...scene.component,
              initialState: { manual: 0, enter: 0, exit: 0 },
              manualTriggers: [
                { id: "go", name: "Go" },
                { id: "link", name: "Player at the link", overrides: [{ interact: "hand", target: LINK }] },
              ],
              rules: [
                { on: { manual: "go" }, do: [{ set: { manual: "state.manual + 1" } }] },
                { on: { interact: "hand-enter", target: LINK }, do: [{ set: { enter: "state.enter + 1" } }] },
                { on: { interact: "hand-exit", target: LINK }, do: [{ set: { exit: "state.exit + 1" } }] },
              ],
            },
          }
        : scene,
    ),
  };

  const renderManual = async () => {
    render(
      <GameProviders repository={{ games: { [SMALL_GAME_ID]: manualGame } }} gameId={SMALL_GAME_ID}>
        <Game />
      </GameProviders>,
    );
    await screen.findByText("Small Game");
    return seen.manualTriggers!;
  };
  const counts = () => seen.gameState!.sceneStates[SCOPE];
  const camera = (ruleIndex: number, interaction: "hand-enter" | "hand-exit") =>
    act(() =>
      receivedLayout.at(-1)!.onPlayerInteraction!({
        scope: SCOPE,
        ruleIndex,
        element: document.querySelector(LINK),
        interaction,
        player: 0,
      }),
    );

  it("lists the shown scenes' triggers, with the state of those that override", async () => {
    const triggers = await renderManual();
    expect(triggers.states()).toEqual([
      { scope: SCOPE, id: "go", name: "Go", order: undefined, presence: undefined },
      {
        scope: SCOPE,
        id: "link",
        name: "Player at the link",
        order: undefined,
        presence: { detected: false, override: undefined, acting: false },
      },
    ]);
  });

  it("fires a manual trigger's rules", async () => {
    const triggers = await renderManual();
    act(() => triggers.fire(SCOPE, "go"));
    expect(counts()).toMatchObject({ manual: 1, enter: 0 });
  });

  it("fires an override trigger's enter rules once, changing no override", async () => {
    const triggers = await renderManual();
    act(() => triggers.fire(SCOPE, "link"));
    expect(counts()).toMatchObject({ manual: 0, enter: 1, exit: 0 });
    expect(triggers.states()[1].presence?.override).toBeUndefined();
  });

  it("forces a condition on and off, firing each edge once, and clears back to what the camera sees", async () => {
    const triggers = await renderManual();
    act(() => triggers.set(SCOPE, "link", true));
    act(() => triggers.set(SCOPE, "link", true));
    expect(counts()).toMatchObject({ enter: 1, exit: 0 });
    act(() => triggers.set(SCOPE, "link", false));
    expect(counts()).toMatchObject({ enter: 1, exit: 1 });
    act(() => triggers.set(SCOPE, "link", undefined));
    expect(counts()).toMatchObject({ enter: 1, exit: 1 });
  });

  it("asks the camera for both halves of an overridden pair, and fires each rule only for its own", async () => {
    await renderManual();
    expect(receivedLayout.at(-1)!.cameraRules!.map(({ interactions }) => interactions)).toEqual([
      ["hand-enter", "hand-exit"],
      ["hand-exit", "hand-enter"],
    ]);
    camera(1, "hand-exit");
    expect(counts()).toBeUndefined();
    camera(1, "hand-enter");
    expect(counts()).toMatchObject({ enter: 1, exit: 0 });
    expect(seen.manualTriggers!.states()[1].presence).toEqual({ detected: true, override: undefined, acting: true });
  });

  it("swallows the camera's events while overridden, but still follows them", async () => {
    const triggers = await renderManual();
    act(() => triggers.set(SCOPE, "link", false));
    camera(1, "hand-enter");
    expect(counts()).toBeUndefined();
    expect(triggers.states()[1].presence).toEqual({ detected: true, override: false, acting: false });
    act(() => triggers.set(SCOPE, "link", undefined));
    expect(counts()).toMatchObject({ enter: 1 });
  });
});

describe("Game stylesheets", () => {
  const FONT_URL = "https://fonts.example/font.css";
  const gameLink = (href: string) => document.head.querySelector(`link[rel="stylesheet"][href="${href}"]`);

  const renderWithStylesheet = (target?: string) =>
    render(
      <GameProviders
        repository={{
          games: {
            [SMALL_GAME_ID]: {
              ...smallGame,
              resources: { ...smallGame.resources, ...(target && { "the-css": { type: "url", target } }) },
              stylesheets: target ? ["the-css"] : undefined,
            },
          },
        }}
        gameId={SMALL_GAME_ID}
      >
        <Game />
      </GameProviders>,
    );

  it("loads an https stylesheet named by the game into the document head", async () => {
    renderWithStylesheet(FONT_URL);
    await waitFor(() => expect(gameLink(FONT_URL)).not.toBeNull());
  });

  it("adds no stylesheet when the game names none", async () => {
    renderWithStylesheet();
    await screen.findByText("Small Game");
    expect(gameLink(FONT_URL)).toBeNull();
  });

  it("skips, with a warning, a stylesheet that is neither https nor same-site", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    renderWithStylesheet("http://other.example/x.css");
    await screen.findByText("Small Game");
    expect(gameLink("http://other.example/x.css")).toBeNull();
    expect(warn).toHaveBeenCalled();
  });
});

describe("Game sounds and reward", () => {
  const sounds = {
    openingMusicResource: "opening",
    stageOpenedSoundResource: "opened",
    stageCompletedSoundResource: "completed",
  };
  const withAudio: GameData = {
    ...smallGame,
    resources: {
      ...smallGame.resources,
      opening: { type: "url", target: "https://sounds.example/opening.mp3" },
      opened: { type: "url", target: "https://sounds.example/opened.mp3" },
      completed: { type: "url", target: "https://sounds.example/completed.mp3" },
    },
  };

  const renderVariant = (game: GameData) =>
    render(
      <GameProviders repository={{ games: { [SMALL_GAME_ID]: game } }} gameId={SMALL_GAME_ID}>
        <Game />
      </GameProviders>,
    );

  /** The src of every media element that has been played. */
  const playedSources = () =>
    playback.play.mock.contexts.map((audio) => (audio instanceof HTMLMediaElement ? audio.src : ""));

  it("plays the opening music on the stages overview", async () => {
    renderVariant({ ...withAudio, sounds });
    await screen.findByText("Small Game");
    await waitFor(() => expect(playedSources()).toContain("https://sounds.example/opening.mp3"));
  });

  it("plays the stage opened sound when a stage opens", async () => {
    renderVariant({ ...withAudio, sounds });
    await enterStage(1);
    await waitFor(() => expect(playedSources()).toContain("https://sounds.example/opened.mp3"));
  });

  it("plays the stage completed sound when a stage is completed", async () => {
    renderVariant({ ...withAudio, sounds });
    await enterStage(1);
    answer("custard");
    await waitFor(() => expect(playedSources()).toContain("https://sounds.example/completed.mp3"));
  });

  it("plays nothing when the game has no sounds", async () => {
    renderVariant(withAudio);
    await enterStage(1);
    answer("custard");
    await screen.findByText("Stage 2");
    expect(playedSources()).toEqual([]);
  });

  it("triggers no reward when the game has none", async () => {
    renderVariant(withAudio);
    await enterStage(1);
    answer("custard");
    await screen.findByText("Stage 2");
    expect(rewardSpy).not.toHaveBeenCalled();
  });

  it("triggers the configured reward once when a stage is completed", async () => {
    renderVariant({ ...withAudio, reward: { animation: "confetti", particleCount: 50 } });
    await enterStage(1);
    setReducedMotion(false); // after entering, which then cuts straight to the stage
    answer("custard");
    await waitFor(() => expect(rewardSpy).toHaveBeenCalledTimes(1));
    expect(useRewardSpy).toHaveBeenCalledWith("reward-element", "confetti", { particleCount: 50 });
  });

  it("doesn't show the stage reward to players who prefer reduced motion, but plays its sound", async () => {
    renderVariant({ ...withAudio, sounds, reward: { animation: "confetti", particleCount: 50 } });
    await enterStage(1);
    answer("custard");
    await waitFor(() => expect(playedSources()).toContain("https://sounds.example/completed.mp3"));
    expect(rewardSpy).not.toHaveBeenCalled();
  });

  describe("from rules", () => {
    /** The small game with audio, whose stages overview plays the given effects as it starts. */
    const withEffects = (effects: GameAction[]): GameData => {
      const [overview, ...others] = withAudio.scenes;
      const rules = [...(overview.component.rules ?? []), { on: { start: true as const }, do: effects }];
      return { ...withAudio, scenes: [{ ...overview, component: { ...overview.component, rules } }, ...others] };
    };

    /** How many effects are waiting in the queue. */
    function QueuedEffects() {
      const { gameState } = useGameState();
      return <output data-testid="queued">{gameState.session.effects.length}</output>;
    }

    const renderEffects = (effects: GameAction[]) =>
      render(
        <GameProviders repository={{ games: { [SMALL_GAME_ID]: withEffects(effects) } }} gameId={SMALL_GAME_ID}>
          <Game />
          <QueuedEffects />
        </GameProviders>,
      );

    const opened = () => playedSources().filter((source) => source.endsWith("/opened.mp3"));
    const burstsOf = (animation: string) =>
      useRewardSpy.mock.calls.filter(([id, shown]) => String(id).startsWith("reward-burst-") && shown === animation);

    it("plays a rule's sound and shows its reward together, once each, then drops them from the queue", async () => {
      setReducedMotion(false);
      renderEffects([{ sound: "opened" }, { reward: { animation: "stars", particleCount: 20 } }]);

      await waitFor(() => expect(opened()).toHaveLength(1));
      await waitFor(() => expect(rewardSpy).toHaveBeenCalledTimes(1));
      expect(burstsOf("stars")[0][2]).toEqual({ particleCount: 20 });
      await waitFor(() => expect(screen.getByTestId("queued")).toHaveTextContent("0"));

      // Dropping them from the queue changed the state, and played nothing again
      expect(opened()).toHaveLength(1);
      expect(rewardSpy).toHaveBeenCalledTimes(1);
    });

    it("stops a rule's sound that stops with its scene as the scene closes, and lets the others play on", async () => {
      renderEffects([{ sound: "opened", stopWithScene: true }, { sound: "completed" }]);
      await waitFor(() => expect(playedSources()).toHaveLength(2));
      const audioOf = (name: string) =>
        playback.play.mock.contexts.find(
          (audio): audio is HTMLMediaElement => audio instanceof HTMLMediaElement && audio.src.endsWith(name),
        )!;
      const tick = () =>
        ["/opened.mp3", "/completed.mp3"].forEach((name) => audioOf(name).dispatchEvent(new Event("timeupdate")));
      tick();
      expect(playback.pause.mock.contexts).toEqual([]);
      await enterStage(1);
      tick();
      expect(playback.pause.mock.contexts).toEqual([audioOf("/opened.mp3")]);
    });

    /**
     * Stands in for the Web Animations API, which jsdom lacks: each animation finishes straight away, as one of no
     * length does.
     * @returns the ids of the elements animated, in order
     */
    const stubAnimations = (): string[] => {
      const animated: string[] = [];
      Element.prototype.animate = vi.fn<Element["animate"]>(function (this: Element) {
        animated.push(this.id);
        const animation = Object.assign(new EventTarget(), {
          onfinish: null as Animation["onfinish"],
          cancel: vi.fn(),
          persist: vi.fn(),
          finish: vi.fn(),
        });
        const finish = () => animation.onfinish as ((event: AnimationPlaybackEvent) => void) | null;
        setTimeout(() => finish()?.(new Event("finish") as AnimationPlaybackEvent));
        return animation as EventTarget & Pick<Animation, "cancel" | "persist" | "onfinish" | "finish"> as Animation;
      });
      onTestFinished(() => {
        Reflect.deleteProperty(Element.prototype, "animate");
      });
      return animated;
    };

    describe("spawned copies", () => {
      const STAGES = "overview:game-overview-stages";
      const LANE =
        '<p id="n">{{state.n}}</p><div id="lane"></div>' +
        '<template id="ob"><i class="ob {{#if state.high}}bat{{else}}ball{{/if}}"></i></template>';

      /** The stages overview, with the lane template, whose start rule does `actions`, with more rules after it. */
      const renderLane = (actions: GameAction[], rules: GameRule[] = []) => {
        const data = withEffects(actions);
        data.scenes[0].component.interactionTemplate = { sourceType: "embedded", content: LANE };
        data.scenes[0].component.rules!.push(...rules);
        function Controls() {
          const { gameState, setGameState } = useGameState();
          const state = gameState.sceneStates[STAGES] ?? {};
          return (
            <>
              <output data-testid="state">{JSON.stringify(state)}</output>
              <button onClick={() => setGameState((previous) => startSceneRuns(previous, [STAGES]))}>reset</button>
            </>
          );
        }
        const view = render(
          <GameProviders repository={{ games: { [SMALL_GAME_ID]: data } }} gameId={SMALL_GAME_ID}>
            <Game />
            <Controls />
          </GameProviders>,
        );
        const copies = () => Array.from(view.container.querySelectorAll("#lane > *"));
        const state = () => JSON.parse(screen.getByTestId("state").textContent ?? "{}") as Record<string, unknown>;
        return { copies, state };
      };

      it("starts a copy's move as it arrives, by its kind from the same rule's state, and removes it at the end", async () => {
        const animated = stubAnimations();
        const { copies, state } = renderLane(
          [{ set: { high: "true" } }, { spawn: "#ob", into: "#lane", name: "obstacle" }],
          [
            {
              on: { actionEnd: "obstacle", target: ".bat" },
              do: [{ effect: "item-move", target: "event", end: { left: 0, top: 0 } }],
            },
            {
              on: { effectEnd: "item-move", target: ".ob" },
              do: [{ despawn: "event" }, { set: { gone: "event.id" } }],
            },
          ],
        );
        await waitFor(() => expect(state().gone).toMatch(/^ob-\d+$/));
        expect(animated).toEqual([state().gone]);
        // The despawn plays from the queue just after the state that records it
        await waitFor(() => expect(copies()).toEqual([]));
      });

      it("keeps copies as the template re-renders, finds them by class, and loses them as the scene resets", async () => {
        const { copies, state } = renderLane(
          [{ spawn: "#ob", into: "#lane" }],
          [
            { on: { after: 100 }, do: [{ set: { n: "1" } }] },
            { on: { interact: "mouse-enter", target: ".ob" }, do: [{ set: { hit: "event.id" } }] },
          ],
        );
        await waitFor(() => expect(copies()).toHaveLength(1));
        const [copy] = copies();
        expect(copy).toHaveClass("ball");
        await waitFor(() => expect(screen.getByText("1", { selector: "#n" })).toBeInTheDocument());
        expect(copies()).toEqual([copy]);
        fireEvent.mouseOver(copy);
        await waitFor(() => expect(state().hit).toBe(copy.id));

        fireEvent.click(screen.getByText("reset"));
        await waitFor(() => expect(copy.isConnected).toBe(false));
      });
    });

    it("runs a series of effects in order for players who prefer reduced motion, as each still ends", async () => {
      setReducedMotion(true);
      const animated = stubAnimations();
      const data = withEffects([
        {
          series: [
            { effect: "item-fall", target: "#a" },
            { effect: "item-fall", target: "#b" },
            { set: { done: "true" } },
          ],
        },
      ]);
      addToOverview(data, '<p id="a"></p><p id="b"></p>');
      function Done() {
        const { gameState } = useGameState();
        return (
          <output data-testid="done">{String(gameState.sceneStates["overview:game-overview-stages"]?.done)}</output>
        );
      }
      render(
        <GameProviders repository={{ games: { [SMALL_GAME_ID]: data } }} gameId={SMALL_GAME_ID}>
          <Game />
          <Done />
        </GameProviders>,
      );
      await waitFor(() => expect(screen.getByTestId("done")).toHaveTextContent("true"));
      expect(animated).toEqual(["a", "b"]);
    });

    it("waits for a slide in a series, and follows a named slide's end with the element it moved", async () => {
      const data = withEffects([
        {
          series: [
            { effect: "item-slide", target: "#a", to: { y: 50 }, durationMs: 50, name: "glide" },
            { set: { done: "true" } },
          ],
        },
      ]);
      data.scenes[0].component.rules!.push({ on: { actionEnd: "glide" }, do: [{ set: { glided: "event.id" } }] });
      addToOverview(data, '<p id="a" data-floor-y="0"></p>');
      function Done() {
        const { gameState } = useGameState();
        const { done, glided } = gameState.sceneStates["overview:game-overview-stages"] ?? {};
        return <output data-testid="done">{`${String(glided)} ${String(done)}`}</output>;
      }
      render(
        <GameProviders repository={{ games: { [SMALL_GAME_ID]: data } }} gameId={SMALL_GAME_ID}>
          <Game />
          <Done />
        </GameProviders>,
      );
      expect(screen.getByTestId("done")).toHaveTextContent("undefined undefined");
      await waitFor(() => expect(screen.getByTestId("done")).toHaveTextContent("a true"));
      expect(document.getElementById("a")).toHaveAttribute("data-floor-y", "50");
      expect(
        document.getElementById("a")?.closest("#scene-interaction"),
        "the overview's item sorts among the players",
      ).not.toBeNull();
    });

    it("fires an outOfBounds rule once, for the element, as a slide takes it past the area's front", async () => {
      const data = withEffects([{ effect: "item-slide", target: "#a", to: { y: 120 }, durationMs: 100 }]);
      data.scenes[0].component.rules!.push({
        on: { outOfBounds: { front: "data.edge" }, target: ".item" },
        do: [{ set: { out: "event.id", times: "state.times + 1" } }],
      });
      Object.assign(data.scenes[0].component, { data: { edge: 100 }, initialState: { times: 0 } });
      addToOverview(data, '<p id="a" class="item" data-floor-y="0"></p><p id="b" class="item" data-floor-y="50"></p>');
      function Out() {
        const { gameState } = useGameState();
        const { out, times } = gameState.sceneStates["overview:game-overview-stages"] ?? {};
        return <output data-testid="out">{`${String(out)} ${String(times)}`}</output>;
      }
      render(
        <GameProviders repository={{ games: { [SMALL_GAME_ID]: data } }} gameId={SMALL_GAME_ID}>
          <Game />
          <Out />
        </GameProviders>,
      );
      await waitFor(() => expect(screen.getByTestId("out")).toHaveTextContent("a 1"));
      await act(() => new Promise((resolve) => setTimeout(resolve, 100)));
      expect(screen.getByTestId("out")).toHaveTextContent("a 1");
    });

    describe("named, so rules follow their end", () => {
      /** The stages overview's state, as the rules following the sound and reward set it. */
      function Ended() {
        const { gameState } = useGameState();
        const { chimed, burst } = gameState.sceneStates["overview:game-overview-stages"] ?? {};
        return <output data-testid="ended">{`chimed:${String(chimed)} burst:${String(burst)}`}</output>;
      }
      const renderNamed = () => {
        const data = withEffects([
          { sound: "opened", name: "chime" },
          { reward: { animation: "stars" }, name: "burst" },
        ]);
        data.scenes[0].component.rules!.push(
          { on: { actionEnd: "chime" }, do: [{ set: { chimed: "true" } }] },
          { on: { actionEnd: "burst" }, do: [{ set: { burst: "true" } }] },
        );
        return render(
          <GameProviders repository={{ games: { [SMALL_GAME_ID]: data } }} gameId={SMALL_GAME_ID}>
            <Game />
            <Ended />
          </GameProviders>,
        );
      };
      const chime = () =>
        playback.play.mock.contexts.find(
          (audio): audio is HTMLMediaElement => audio instanceof HTMLMediaElement && audio.src.endsWith("/opened.mp3"),
        );

      it("ends a sound once it has played, and a reward once it has shown", async () => {
        setReducedMotion(false);
        renderNamed();
        await waitFor(() => expect(screen.getByTestId("ended")).toHaveTextContent("chimed:undefined burst:true"));
        act(() => chime()!.dispatchEvent(new Event("ended")));
        await waitFor(() => expect(screen.getByTestId("ended")).toHaveTextContent("chimed:true burst:true"));
      });

      it("ends a reward at once for players who prefer reduced motion, as it isn't shown", async () => {
        setReducedMotion(true);
        renderNamed();
        await waitFor(() => expect(screen.getByTestId("ended")).toHaveTextContent("burst:true"));
        expect(rewardSpy).not.toHaveBeenCalled();
      });
    });

    describe("with a target", () => {
      /** A template that gives the targeted elements, on the scene whose rule asks for the reward. */
      const renderTargeted = (target: string) => {
        const data = withEffects([{ reward: { animation: "stars" }, target, delayMs: 50 }]);
        addToOverview(data, '<div class="spot" id="spot-1"></div><div class="spot" id="spot-2"></div>');
        return render(
          <GameProviders repository={{ games: { [SMALL_GAME_ID]: data } }} gameId={SMALL_GAME_ID}>
            <Game />
          </GameProviders>,
        );
      };

      // A burst that doesn't finish keeps its anchor to look at
      beforeEach(() => {
        setReducedMotion(false);
        rewardSpy.mockReturnValue(new Promise(() => {}));
      });
      afterEach(() => {
        rewardSpy.mockImplementation(() => Promise.resolve());
      });

      it("starts one burst from the centre of each matching element", async () => {
        vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
          return this.id === "spot-2" ? new DOMRect(100, 200, 10, 20) : new DOMRect(0, 0, 10, 10);
        });
        const { container } = renderTargeted(".spot");
        await waitFor(() => expect(burstsOf("stars")).toHaveLength(2));
        const anchors = Array.from(container.querySelectorAll<HTMLElement>('[id^="reward-burst-"]'));
        expect(anchors.map((element) => [element.style.position, element.style.left, element.style.top])).toEqual([
          ["fixed", "5px", "5px"],
          ["fixed", "105px", "210px"],
        ]);
      });

      it("starts from the element its rule fired for, with the target event", async () => {
        vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
          return this.classList.contains("copy") ? new DOMRect(100, 200, 10, 20) : new DOMRect(0, 0, 10, 10);
        });
        const data = withEffects([{ spawn: "#t", into: "#lane", name: "made" }]);
        data.scenes[0].component.interactionTemplate = {
          sourceType: "embedded",
          content: '<div id="lane"></div><template id="t"><i class="copy"></i></template>',
        };
        data.scenes[0].component.rules!.push({
          on: { actionEnd: "made" },
          do: [{ reward: { animation: "stars" }, target: "event" }],
        });
        const { container } = render(
          <GameProviders repository={{ games: { [SMALL_GAME_ID]: data } }} gameId={SMALL_GAME_ID}>
            <Game />
          </GameProviders>,
        );
        await waitFor(() => expect(burstsOf("stars")).toHaveLength(1));
        const burst = container.querySelector<HTMLElement>('[id^="reward-burst-"]')!;
        expect([burst.style.position, burst.style.left, burst.style.top]).toEqual(["fixed", "105px", "210px"]);
      });

      it("starts from the middle of the game if the element has gone, warning that it matches nothing", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        const { container } = renderTargeted("#nothing");
        await waitFor(() =>
          expect(warn).toHaveBeenCalledWith(expect.stringContaining('"#nothing" matches nothing in the scene')),
        );
        await waitFor(() => expect(burstsOf("stars")).toHaveLength(1));
        const burst = container.querySelector<HTMLElement>('[id^="reward-burst-"]')!;
        expect(burst.style.position).toBe("absolute");
        expect(burst.style.left).toBe("50vw");
      });
    });

    it("waits each effect's delayMs before playing it", async () => {
      renderEffects([{ sound: "opened", delayMs: 300 }]);
      await screen.findByText("Small Game");
      await act(() => new Promise((resolve) => setTimeout(resolve, 150)));
      expect(opened()).toEqual([]);
      await waitFor(() => expect(opened()).toHaveLength(1));
    });

    it("still plays a delayed sound after its scene has closed", async () => {
      renderEffects([{ sound: "opened", delayMs: 100 }, { enterStage: "stage-1" }]);
      // The overview, which lists the stage, closes as the stage opens
      await waitFor(() => expect(screen.queryByText("Stage 1")).toBeNull());
      await waitFor(() => expect(opened()).toHaveLength(1));
    });

    it("doesn't show a rule's reward to players who prefer reduced motion, but plays its sound", async () => {
      renderEffects([{ sound: "opened" }, { reward: { animation: "stars" } }]);
      await waitFor(() => expect(opened()).toHaveLength(1));
      await waitFor(() => expect(screen.getByTestId("queued")).toHaveTextContent("0"));
      expect(burstsOf("stars")).toEqual([]);
    });
  });

  it("doesn't replay the reward or sound for stages completed before the game was continued", async () => {
    const game = { ...withAudio, sounds, reward: { animation: "confetti", particleCount: 50 } } satisfies GameData;
    saveGameState(SMALL_GAME_ID, completeChallenge(createBlankGameState(game), "stage-1", "stage-1-challenge"));
    renderVariant(game);

    await screen.findByText("Stage 2");
    await waitFor(() => expect(playedSources()).toContain("https://sounds.example/opening.mp3"));
    expect(rewardSpy).not.toHaveBeenCalled();
    expect(playedSources()).not.toContain("https://sounds.example/completed.mp3");
  });

  it("keeps the screen awake until every stage is complete", async () => {
    const sentinel = new FakeWakeLockSentinel();
    const { request, restore } = stubWakeLock(async () => sentinel);
    wakeLockRestores.push(restore);
    renderGame();
    await screen.findByText("Small Game");
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));

    await enterStage(1);
    answer("custard");
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());
    await enterStage(2);
    answer("trifle");

    await waitFor(() => expect(sentinel.released).toBe(true));
  });
});

describe("Game's person-scale sizes", () => {
  /** Renders the small game's overview with a template that shows a door's height in floor units. */
  const renderDoorHeight = () => {
    const data: GameData = structuredClone(smallGame);
    addToOverview(data, '<p id="door">{{scale.door}}</p>');
    render(
      <GameProviders repository={{ games: { [SMALL_GAME_ID]: data } }} gameId={SMALL_GAME_ID}>
        <Game />
      </GameProviders>,
    );
  };
  afterEach(() => localStorage.clear());

  it("gives templates sizes for the default floor when nobody has measured it", async () => {
    renderDoorHeight();
    // A 2 m door on a 2.6 m wide floor
    await waitFor(() => expect(document.getElementById("door")).toHaveTextContent("76.9"));
  });

  it("gives templates sizes for the chosen camera's measured floor", async () => {
    saveFloorSize(cameraKeyOf(loadCameraChoice()), { width: 4, depth: 3 });
    renderDoorHeight();
    await waitFor(() => expect(document.getElementById("door")).toHaveTextContent("50"));
  });
});
