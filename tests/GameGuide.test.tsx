import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import GameGuide from "../src/components/guide/GameGuide";
import { RECONNECT_MS } from "../src/components/guide/GameProgress";
import type { GameData } from "../src/entities/data/GameData";
import { GameDataProvider } from "../src/providers/GameDataProvider";
import GameRepositoryProvider from "../src/providers/GameRepositoryProvider";
import { challenge, game, stage } from "./data/GameBuilders";
import { localGame } from "./helpers/LocalGames";

/** Stands in for the browser's EventSource, which jsdom lacks; tests open, message and fail it by hand. */
class FakeEventSource {
  static readonly CLOSED = 2;
  static opened: FakeEventSource[] = [];
  readyState = 0;
  onopen: (() => void) | null = null;
  onmessage: ((event: MessageEvent<string>) => void) | null = null;
  onerror: (() => void) | null = null;
  url: string;
  constructor(url: string) {
    this.url = url;
    FakeEventSource.opened.push(this);
  }
  close() {
    this.readyState = FakeEventSource.CLOSED;
  }
  /** Connects, and sends progress. */
  send(progress: object) {
    act(() => {
      this.onopen?.();
      this.onmessage?.(new MessageEvent("message", { data: JSON.stringify(progress) }));
    });
  }
  /** Fails, closed for good (as on a 404) or not. */
  fail(closed: boolean) {
    if (closed) this.close();
    act(() => this.onerror?.());
  }
}

const latest = () => FakeEventSource.opened.at(-1)!;

const guideGame: GameData = {
  ...game(
    ["game-overview-stages"],
    [
      stage("s1", [{ ...challenge("c1"), label: "Find the keys" }], {
        label: "Landing",
        gameGuideData: { steps: [{ type: "host-activity", title: "Welcome the players" }] },
      }),
      stage(
        "s2",
        [
          {
            ...challenge("c2"),
            label: "Mazes",
            notes: "Get out the pens",
            solution: { answers: [] },
            gameGuideData: {
              description: "Find the packet.",
              steps: [
                { type: "npc-speech", title: "Reindeer: reindeer-1", description: "We lost Rudolph!" },
                { type: "player-activity", title: "Solve the mazes", images: ["maze"] },
              ],
            },
          },
        ],
        { label: "Forest" },
      ),
    ],
  ),
  gameGuide: true,
  resources: { maze: { type: "url", target: "https://example.com/maze.png" } },
};

const renderGuide = (data: GameData = guideGame) =>
  render(
    <MemoryRouter>
      <GameRepositoryProvider source={{ type: "RawRepository", repository: { games: { g: data } } }}>
        <GameDataProvider id="g">
          <GameGuide />
        </GameDataProvider>
      </GameRepositoryProvider>
    </MemoryRouter>,
  );

const heading = (name: string | RegExp) => screen.getByRole("button", { name });

beforeEach(() => {
  FakeEventSource.opened = [];
  vi.stubGlobal("EventSource", FakeEventSource);
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("game guide overview", () => {
  it("shows a block per stage: its characters, its puzzles and searches with their rooms, and its keywords", async () => {
    const withOverview: GameData = {
      ...guideGame,
      stages: [
        stage(
          "s1",
          [
            {
              ...challenge("c1"),
              solution: { answers: ["forest", "woods"] },
              gameGuideData: {
                steps: [
                  { type: "npc-speech", title: "Reindeer: reindeer-1" },
                  {
                    type: "player-activity",
                    title: "Solve the mazes",
                    overview: { name: "Mazes", rooms: ["kitchen", "fridge"] },
                  },
                ],
              },
            },
          ],
          {
            label: "Landing",
            gameGuideData: {
              characters: ["Crumbles", "Reindeer-icorns"],
              steps: [
                { type: "player-activity", title: "Find the keys", overview: { name: "Keys", rooms: ["corridor"] } },
              ],
            },
          },
        ),
        stage("s2", [{ ...challenge("c2"), solution: { answers: [] } }], { label: "Waterfall" }),
      ],
    };
    renderGuide(withOverview);

    const overview = await screen.findByRole("region", { name: "Overview" });
    const [first, second] = within(overview)
      .getAllByRole("listitem")
      .filter((item) => item.matches(".guide-overview-block"));
    expect(within(first).getByRole("heading")).toHaveTextContent("1. Landing (Crumbles, Reindeer-icorns)");
    expect(
      within(first)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual(["Keys (corridor)", "Mazes (kitchen, fridge)"]);
    expect(within(first).getByText("FOREST or WOODS")).toBeInTheDocument();

    expect(within(second).getByRole("heading")).toHaveTextContent(/^2\. Waterfall$/);
    expect(within(second).queryByRole("listitem")).toBeNull();
    expect(second.querySelector(".guide-overview-keyword")).toBeNull();
  });
});

describe("game guide", () => {
  it("lists stages and challenges, folded, with each challenge's notes and completion as steps", async () => {
    renderGuide();
    expect(await screen.findByRole("heading", { level: 1, name: "Test Game" })).toBeInTheDocument();
    expect(document.title).toBe("Guide: Test Game");
    expect(heading("1. Stage: Landing")).toHaveAttribute("aria-expanded", "false");
    // Folded, a body stays in the page, hidden, for printing
    expect(screen.getByText("2.1. Challenge: Mazes")).not.toBeVisible();

    fireEvent.click(heading("2. Stage: Forest"));
    fireEvent.click(heading("2.1. Challenge: Mazes"));
    const steps = screen
      .getAllByRole("listitem")
      .filter((item) => item.matches(".guide-step"))
      .map((item) => within(item).getByRole("heading").textContent);
    expect(steps).toEqual([
      "Reindeer: reindeer-1▾",
      "Activity: Solve the mazes▾",
      "Operator: notes▾",
      "Completion: complete challenge",
    ]);
    expect(screen.getByText("Find the packet.")).toBeInTheDocument();
  });

  it("toggles a section with its heading, and shows a step's text and pictures", async () => {
    renderGuide();
    fireEvent.click(await screen.findByRole("button", { name: "2. Stage: Forest" }));
    fireEvent.click(heading("2.1. Challenge: Mazes"));
    fireEvent.click(heading(/Reindeer: reindeer-1/));
    expect(screen.getByText("We lost Rudolph!")).toBeVisible();
    fireEvent.click(heading(/Reindeer: reindeer-1/));
    expect(screen.getByText("We lost Rudolph!")).not.toBeVisible();

    fireEvent.click(heading(/Solve the mazes/));
    fireEvent.click(screen.getByRole("button", { name: "maze" }));
    expect(screen.getByRole("dialog", { name: "Picture" })).toBeInTheDocument();
  });

  it("follows the game: opens only the current stage and challenge, and ticks what's solved", async () => {
    renderGuide();
    await screen.findByRole("heading", { level: 1 });
    fireEvent.click(heading("1. Stage: Landing"));

    latest().send({ stageId: "s2", challengeId: "c2", solved: ["s1/c1"] });
    expect(heading("1. Stage: Landing ✔")).toHaveAttribute("aria-expanded", "false");
    expect(heading("2. Stage: Forest")).toHaveAttribute("aria-expanded", "true");
    expect(heading("2.1. Challenge: Mazes")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("button", { name: "Follow" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Follow" })).toBeEnabled();
  });

  it("expands every section, and collapses them all", async () => {
    renderGuide();
    fireEvent.click(await screen.findByRole("button", { name: "Expand all" }));
    expect(heading("2.1. Challenge: Mazes")).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByText("We lost Rudolph!")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Collapse all" }));
    expect(heading("1. Stage: Landing")).toHaveAttribute("aria-expanded", "false");
    expect(screen.getByText("We lost Rudolph!")).not.toBeVisible();
  });

  it("opens a picture fitted to the screen, and zooms in from there", async () => {
    renderGuide();
    fireEvent.click(await screen.findByRole("button", { name: "Expand all" }));
    fireEvent.click(screen.getByRole("button", { name: "maze" }));
    const viewer = screen.getByRole("dialog", { name: "Picture" });
    const area = viewer.querySelector<HTMLElement>(".guide-viewer-picture")!;
    const picture = within(viewer).getByRole("presentation");
    Object.defineProperties(area, { clientWidth: { value: 800 }, clientHeight: { value: 400 } });
    Object.defineProperties(picture, { naturalWidth: { value: 2000 }, naturalHeight: { value: 2000 } });
    fireEvent.load(picture);
    expect(picture).toHaveStyle({ width: "400px" });
    expect(within(viewer).getByTitle("Zoom out")).toBeDisabled();
    fireEvent.click(within(viewer).getByTitle("Zoom in"));
    expect(picture).toHaveStyle({ width: "600px" });
    expect(within(viewer).getByTitle("Zoom out")).toBeEnabled();
  });

  it("opens the next stage to play while the map shows", async () => {
    renderGuide();
    await screen.findByRole("heading", { level: 1 });
    latest().send({ stageId: null, challengeId: null, solved: ["s1/c1"] });
    expect(heading("2.1. Challenge: Mazes")).toHaveAttribute("aria-expanded", "true");
  });

  it("stops following with Follow off, but still toggles by hand", async () => {
    renderGuide();
    await screen.findByRole("heading", { level: 1 });
    latest().send({ stageId: "s1", challengeId: "c1", solved: [] });
    fireEvent.click(screen.getByRole("button", { name: "Follow" }));
    expect(screen.getByRole("button", { name: "Follow" })).toHaveAttribute("aria-pressed", "false");
    latest().send({ stageId: "s2", challengeId: "c2", solved: ["s1/c1"] });
    expect(heading("1. Stage: Landing ✔")).toHaveAttribute("aria-expanded", "true");
    expect(heading("2. Stage: Forest")).toHaveAttribute("aria-expanded", "false");
  });

  it("shows it is reconnecting, disables Follow, and opens the stream again after a refusal", async () => {
    renderGuide();
    await screen.findByRole("heading", { level: 1 });
    vi.useFakeTimers();
    latest().send({ stageId: "s1", challengeId: "c1", solved: [] });
    latest().fail(true);
    expect(screen.getByRole("status")).toHaveTextContent("Disconnected, reconnecting…");
    expect(screen.getByRole("button", { name: "Follow" })).toBeDisabled();

    expect(FakeEventSource.opened).toHaveLength(1);
    act(() => vi.advanceTimersByTime(RECONNECT_MS));
    expect(FakeEventSource.opened).toHaveLength(2);
    expect(latest().url).toMatch(/\/api\/g\/progress$/);
  });

  it("leaves a dropped stream to the browser to reconnect", async () => {
    renderGuide();
    await screen.findByRole("heading", { level: 1 });
    vi.useFakeTimers();
    latest().fail(false);
    act(() => vi.advanceTimersByTime(RECONNECT_MS));
    expect(FakeEventSource.opened).toHaveLength(1);
  });

  it("says when the game has no guide", async () => {
    renderGuide({ ...guideGame, gameGuide: false });
    expect(await screen.findByText("This game has no guide.")).toBeInTheDocument();
  });
});

describe("Unicornica's guide", () => {
  const unicornica = localGame("unicornica");

  it("guides every challenge, and places every setup step", () => {
    expect(unicornica.gameGuide).toBe(true);
    const unguided = unicornica.stages.flatMap((s) => s.challenges).filter((c) => !c.gameGuideData?.steps?.length);
    expect(unguided.map((c) => c.id)).toEqual([]);
    expect(unicornica.setupGuide?.length).toBeGreaterThan(0);
    expect(unicornica.setupGuide?.filter((s) => !s.location.trim())).toEqual([]);
  });
});
