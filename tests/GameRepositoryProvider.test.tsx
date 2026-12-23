import { render, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import type { GameRepository } from "../src/entities/GameRepository";
import type { GameSource } from "../src/entities/GameSource";
import { GameRepositoryContext, type GameRepositoryContextType } from "../src/providers/GameRepositoryContext";
import GameRepositoryProvider from "../src/providers/GameRepositoryProvider";
import { getBaseURL } from "../src/util/ObjectUtils";
import { simpleGameData } from "./data/SampleGameState";
import { server } from "./mocks/server";

const source: GameSource = { type: "LocalRepository", path: "game-repository.json" };

/** Renders the provider for a source, returning a reader for the repository it provides. */
const renderSource = (repositorySource: GameSource) => {
  let contextValue: GameRepositoryContextType | undefined;
  render(
    <GameRepositoryProvider source={repositorySource}>
      <GameRepositoryContext.Consumer>
        {(context) => {
          contextValue = context;
          return null;
        }}
      </GameRepositoryContext.Consumer>
    </GameRepositoryProvider>,
  );
  return () => contextValue!.repository;
};

/** Serves a repository at a path on the test site, and renders the provider for it once it loads. */
const loadServed = async (path: string, repository: GameRepository) => {
  server.use(http.get(`/${path}`, () => HttpResponse.json(repository)));
  const loaded = renderSource({ type: "LocalRepository", path });
  await waitFor(() => expect(loaded().ready).toBe(true));
  return loaded();
};

const site = getBaseURL().toString();

describe("GameRepositoryProvider", () => {
  it("loads every game in the site's repository", async () => {
    const repository = renderSource(source);
    await waitFor(() => expect(repository().ready).toBe(true));
    expect(Object.keys(repository().games).sort()).toEqual(["magic-trifle", "party-games", "rules-demo", "unicornica"]);
    expect(repository().gameErrors).toEqual({});
  });

  it("resolves an inline game's relative targets against the repository's directory", async () => {
    const repository = await loadServed("collections/inline.json", { games: { simple: simpleGameData } });
    expect(repository.games.simple.title).toBe("Simple Game");
    expect(repository.gameBases.simple).toBe(new URL("collections/", site).toString());
  });

  it("fetches a relative reference beside the repository, resolving its targets against the game's own file", async () => {
    server.use(http.get("/collections/games/one.json", () => HttpResponse.json(simpleGameData)));
    const repository = await loadServed("collections/repo.json", {
      games: { one: { type: "relative", target: "games/one.json" } },
    });
    expect(repository.games.one.title).toBe("Simple Game");
    expect(repository.gameBases.one).toBe(new URL("collections/games/", site).toString());
  });

  it("fetches a url reference, resolving its targets against the URL's directory", async () => {
    server.use(http.get("https://games.example.com/shared/two.json", () => HttpResponse.json(simpleGameData)));
    const repository = await loadServed("url-repo.json", {
      games: { two: { type: "url", target: "https://games.example.com/shared/two.json" } },
    });
    expect(repository.games.two.title).toBe("Simple Game");
    expect(repository.gameBases.two).toBe("https://games.example.com/shared/");
  });

  it("skips a referenced game that fails to load, keeping the others", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    server.use(
      http.get("/broken/bad.json", () => new HttpResponse("{ not json", { headers: { "Content-Type": "text/json" } })),
    );
    const repository = await loadServed("broken/repo.json", {
      games: {
        missing: { type: "relative", target: "missing.json" },
        bad: { type: "relative", target: "bad.json" },
        inline: simpleGameData,
      },
    });
    expect(Object.keys(repository.games)).toEqual(["inline"]);
    expect(repository.gameErrors.missing).toContain("404");
    expect(repository.gameErrors.bad).toBeDefined();
  });

  it("ignores a result for a source that has since changed", async () => {
    server.use(
      http.get("/slow.json", async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
        return HttpResponse.json({ games: { slow: simpleGameData } });
      }),
      http.get("/fast.json", () => HttpResponse.json({ games: { fast: simpleGameData } })),
    );
    let contextValue: GameRepositoryContextType | undefined;
    const consumer = (
      <GameRepositoryContext.Consumer>
        {(context) => {
          contextValue = context;
          return null;
        }}
      </GameRepositoryContext.Consumer>
    );
    const { rerender } = render(
      <GameRepositoryProvider source={{ type: "LocalRepository", path: "slow.json" }}>
        {consumer}
      </GameRepositoryProvider>,
    );
    rerender(
      <GameRepositoryProvider source={{ type: "LocalRepository", path: "fast.json" }}>
        {consumer}
      </GameRepositoryProvider>,
    );
    await waitFor(() => expect(contextValue!.repository.ready).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(Object.keys(contextValue!.repository.games)).toEqual(["fast"]);
  });
});

describe("GameRepositoryProvider with a raw repository", () => {
  it("provides it as ready on the first render, without fetching, with no location for its games", () => {
    const repository = renderSource({ type: "RawRepository", repository: { games: { simple: simpleGameData } } });
    expect(repository().ready).toBe(true);
    expect(repository().gameBases).toEqual({ simple: undefined });
  });

  it("gives a relative reference an error, as there is nothing to resolve it against", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const repository = renderSource({
      type: "RawRepository",
      repository: { games: { one: { type: "relative", target: "one.json" }, simple: simpleGameData } },
    });
    await waitFor(() => expect(repository().ready).toBe(true));
    expect(repository().gameErrors.one).toContain("Raw repository does not support relative");
    expect(Object.keys(repository().games)).toEqual(["simple"]);
  });
});

describe("GameRepositoryProvider when the fetch fails", () => {
  it("reports a network failure as not ready, with the error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    server.use(http.get("/game-repository.json", () => HttpResponse.error()));
    const repository = renderSource(source);
    await waitFor(() => expect(repository().error).toBeDefined());
    expect(repository().ready).toBe(false);
  });

  it("reports an error status response with a JSON body as not ready, with the error", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    server.use(http.get("/game-repository.json", () => HttpResponse.json({ message: "Not found" }, { status: 404 })));
    const repository = renderSource(source);
    await waitFor(() => expect(repository().loading).toBe(false));
    expect(repository().ready).toBe(false);
    expect(repository().error).toBeDefined();
  });
});
