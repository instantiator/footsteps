import { render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { useContext } from "react";
import { describe, expect, it, vi } from "vitest";
import type { GameData, GameResourceDefinitions } from "../src/entities/data/GameData";
import type { GameRepository } from "../src/entities/GameRepository";
import type { GameSource } from "../src/entities/GameSource";
import { GameDataContext } from "../src/providers/GameDataContext";
import { GameDataProvider } from "../src/providers/GameDataProvider";
import GameRepositoryProvider from "../src/providers/GameRepositoryProvider";
import { getBaseURL } from "../src/util/ObjectUtils";
import { server } from "./mocks/server";

const gameWith = (resources?: GameResourceDefinitions): GameData => ({
  title: "Resource Game",
  description: "A game for tests.",
  scenes: [],
  stages: [],
  gameContainerStyle: {},
  resources,
});

const rawSource = (games: GameRepository["games"]): GameSource => ({
  type: "RawRepository",
  repository: { games },
});

/** Prints the game's title and resolved resources, once ready. */
const Loaded = () => {
  const { gameData, gameId, resources } = useContext(GameDataContext);
  return <output aria-label="game">{JSON.stringify({ gameId, title: gameData.title, resources })}</output>;
};

const Loading = () => <p>loading</p>;

const renderProvider = (source: GameSource, id: string) =>
  render(
    <GameRepositoryProvider source={source}>
      <GameDataProvider id={id} loadingView={<Loading />}>
        <Loaded />
      </GameDataProvider>
    </GameRepositoryProvider>,
  );

const loadedGame = async () => JSON.parse((await screen.findByRole("status", { name: "game" })).textContent!);

describe("GameDataProvider", () => {
  it("waits for the repository, then provides the requested game", async () => {
    renderProvider({ type: "LocalRepository", path: "game-repository.json" }, "magic-trifle");
    expect(screen.getByText("loading")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "game" })).toBeNull();

    const game = await loadedGame();
    expect(game.gameId).toBe("magic-trifle");
    expect(game.title).toBe("Nanny's Magic Trifle");
  });

  it("says why, in place of the loading view, when the game's own file couldn't be loaded", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    server.use(
      http.get("/refs.json", () => HttpResponse.json({ games: { gone: { type: "relative", target: "gone.json" } } })),
    );
    renderProvider({ type: "LocalRepository", path: "refs.json" }, "gone");
    expect(await screen.findByText(/^Couldn't load this game: 404/)).toBeInTheDocument();
    expect(screen.queryByText("loading")).toBeNull();
  });

  it("shows the loading view for an id the repository does not have", () => {
    renderProvider(rawSource({ real: gameWith() }), "unknown");
    expect(screen.getByText("loading")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "game" })).toBeNull();
  });

  it.each(["constructor", "toString"])("shows the loading view for the inherited key %s", (id) => {
    renderProvider(rawSource({ real: gameWith() }), id);
    expect(screen.getByText("loading")).toBeInTheDocument();
  });

  it("resolves local resources against the site, and url resources as they are", async () => {
    renderProvider(
      rawSource({
        g: gameWith({
          local: { type: "local", target: "games/magic-trifle/bells.mp3" },
          remote: { type: "url", target: "https://example.com/a/b.png" },
        }),
      }),
      "g",
    );
    const { resources } = await loadedGame();
    expect(resources).toEqual({
      local: new URL("games/magic-trifle/bells.mp3", getBaseURL()).toString(),
      remote: "https://example.com/a/b.png",
    });
  });

  it("resolves relative resources against the directory of a remote repository", async () => {
    const src = new URL("https://example.com/repos/one/repo.json");
    server.use(
      http.get(src.toString(), () =>
        HttpResponse.json({ games: { g: gameWith({ pic: { type: "relative", target: "img/pic.png" } }) } }),
      ),
    );
    renderProvider({ type: "RemoteRepository", src }, "g");
    const { resources } = await loadedGame();
    expect(resources).toEqual({ pic: "https://example.com/repos/one/img/pic.png" });
  });

  it("shows the loading view for a relative resource in a raw repository, which has no location", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    renderProvider(rawSource({ g: gameWith({ pic: { type: "relative", target: "pic.png" } }) }), "g");
    expect(screen.getByText("loading")).toBeInTheDocument();
    expect(screen.queryByRole("status", { name: "game" })).toBeNull();
    expect(error).toHaveBeenCalledWith("Error loading game resources:", expect.anything());
    error.mockRestore();
  });

  it("shows the loading view for a rule expression that doesn't compile", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken: GameData = {
      ...gameWith(),
      scenes: [
        {
          purpose: "game-overview-title",
          component: { type: "scroll", contents: [], data: {}, rules: [{ on: { when: "1 +" }, do: [] }] },
        },
      ],
    };
    renderProvider(rawSource({ g: broken }), "g");
    expect(screen.getByText("loading")).toBeInTheDocument();
    expect(error).toHaveBeenCalledWith(
      "Error in game rules:",
      expect.objectContaining({ message: expect.stringContaining("rules[0].on.when") }),
    );
    error.mockRestore();
  });
});
