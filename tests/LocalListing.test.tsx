import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import LocalListing from "../src/components/landing/LocalListing";
import { FAILED_REPOSITORY, LOADING_REPOSITORY } from "../src/entities/GameRepository";
import { GameRepositoryContext } from "../src/providers/GameRepositoryContext";
import GameRepositoryProvider from "../src/providers/GameRepositoryProvider";
import { simpleGameData, simpleRepository } from "./data/SampleGameState";

describe("LocalListing", () => {
  it("shows a loading status while the repository loads", () => {
    render(
      <GameRepositoryContext.Provider
        value={{ source: { type: "LocalRepository", path: "x.json" }, repository: LOADING_REPOSITORY }}
      >
        <LocalListing promoted={false} />
      </GameRepositoryContext.Provider>,
    );
    expect(screen.getByText("Status: Loading...")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("shows the error when the repository failed to load", () => {
    render(
      <GameRepositoryContext.Provider
        value={{
          source: { type: "LocalRepository", path: "x.json" },
          repository: { ...FAILED_REPOSITORY, error: "TypeError: failed to fetch" },
        }}
      >
        <LocalListing promoted={false} />
      </GameRepositoryContext.Provider>,
    );
    expect(screen.getByText("Status: TypeError: failed to fetch")).toBeInTheDocument();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("says on the Games tab which referenced games couldn't be loaded, below the tiles of those that could", () => {
    render(
      <MemoryRouter>
        <GameRepositoryContext.Provider
          value={{
            source: { type: "LocalRepository", path: "x.json" },
            repository: {
              ready: true,
              loading: false,
              games: { "simple-game": { ...simpleGameData, promoted: true } },
              gameBases: { "simple-game": undefined },
              gameErrors: { missing: "404 Not Found" },
            },
          }}
        >
          <LocalListing promoted />
        </GameRepositoryContext.Provider>
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Play Simple Game" })).toBeInTheDocument();
    expect(screen.getByText("Couldn't load missing: 404 Not Found")).toBeInTheDocument();
  });

  it("lists each game of a ready repository as a tile linking to play it", () => {
    const otherGame = { ...simpleGameData, title: "Other Game", description: "Another game for tests." };
    render(
      <MemoryRouter>
        <GameRepositoryProvider
          source={{
            type: "RawRepository",
            repository: { games: { "simple-game": simpleGameData, "other-game": otherGame } },
          }}
        >
          <LocalListing promoted={false} />
        </GameRepositoryProvider>
      </MemoryRouter>,
    );

    expect(screen.queryByText(/^Status:/)).toBeNull();
    expect(screen.getByRole("link", { name: "Play Simple Game" })).toHaveAttribute("href", "/game/simple-game");
    expect(screen.getByRole("link", { name: "Play Other Game" })).toHaveAttribute("href", "/game/other-game");
    expect(screen.getByText("simple-game")).toBeInTheDocument();
    expect(screen.getByText("A simple game for tests.")).toBeInTheDocument();
    expect(screen.getByText("other-game")).toBeInTheDocument();
    expect(screen.getByText("Another game for tests.")).toBeInTheDocument();
  });

  it("keeps the listing free of nested lists other than each game's badges, now that credits live under Attributions", () => {
    render(
      <MemoryRouter>
        <GameRepositoryProvider source={{ type: "RawRepository", repository: simpleRepository }}>
          <LocalListing promoted={false} />
        </GameRepositoryProvider>
      </MemoryRouter>,
    );
    expect(screen.queryAllByRole("list").filter((list) => !list.classList.contains("game-badges"))).toEqual([]);
  });

  it.each([
    [true, ["Play B", "Play D"]],
    [false, ["Play A", "Play C"]],
  ])("with promoted %s, lists those games only, in repository order", (promoted, expected) => {
    const game = (title: string, isPromoted?: boolean) => ({ ...simpleGameData, title, promoted: isPromoted });
    render(
      <MemoryRouter>
        <GameRepositoryProvider
          source={{
            type: "RawRepository",
            repository: { games: { a: game("A"), b: game("B", true), c: game("C"), d: game("D", true) } },
          }}
        >
          <LocalListing promoted={promoted} />
        </GameRepositoryProvider>
      </MemoryRouter>,
    );
    expect(screen.getAllByRole("link").map((link) => link.getAttribute("aria-label"))).toEqual(expected);
  });
});
