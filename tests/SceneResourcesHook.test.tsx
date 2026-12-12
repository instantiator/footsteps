import { Blob as NodeBlob } from "node:buffer";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSceneResources } from "../src/components/core/SceneResourcesHook";
import { enterStage } from "../src/components/core/logic/GameClickUtils";
import { createBlankGameState, type GameState } from "../src/entities/state/GameState";
import { GameDataContext } from "../src/providers/GameDataContext";
import { ResourceCache } from "../src/providers/ResourceCache";
import { ResourceCacheContext } from "../src/providers/ResourceCacheContext";
import { challenge, game, stage } from "./data/GameBuilders";

/** A game whose title scene needs `title`, its stage-one challenge `one`, and stage-two challenge `two`. */
const data = game(["game-overview-title"], [stage("one", [challenge("a")]), stage("two", [challenge("b")])]);
data.config = { sequential: false, autoAdvanceStages: false };
data.scenes[0].requiredResources = ["title"];
data.stages[0].challenges[0].scenes[0].requiredResources = ["one"];
data.stages[1].challenges[0].scenes[0].cachedResources = ["two", "later"];

const URLS = { title: "/t.mp4", one: "/1.mp4", two: "/2.mp4", later: "/later.mp4" };
const blank = createBlankGameState(data);
const inStage = (id: string): GameState => enterStage(blank, id)!;

let revoked: string[];
let made: number;
let release: () => void;

beforeEach(() => {
  vi.stubGlobal("Blob", NodeBlob);
  revoked = [];
  made = 0;
  vi.stubGlobal(
    "URL",
    class extends URL {
      static createObjectURL = () => `blob:${++made}`;
      static revokeObjectURL = (url: string) => void revoked.push(url);
    },
  );
  // The `one` download waits until the test releases it
  const gate = new Promise<void>((resolve) => (release = resolve));
  vi.stubGlobal("fetch", async (url: string) => {
    if (url === URLS.one) await gate;
    return new Response(url);
  });
});
afterEach(() => vi.unstubAllGlobals());

/** Renders the hook over the given state, with a cache of the game's four resources, `checksummed` ones with a sha256. */
const setup = (checksummed: string[] = []) => {
  const sha256 = (name: string) => (checksummed.includes(name) ? "0".repeat(64) : undefined);
  const cache = new ResourceCache(
    Object.fromEntries(Object.entries(URLS).map(([name, url]) => [name, { url, sha256: sha256(name) }])),
    undefined,
  );
  const gameData = {
    ...data,
    resources: Object.fromEntries(
      Object.entries(URLS).map(([name, target]) => [name, { type: "local" as const, target, sha256: sha256(name) }]),
    ),
  };
  const wrapper = ({ children }: { children: ReactNode }) => (
    <GameDataContext.Provider
      value={{ gameData, gameId: "g", gameBase: undefined, resources: URLS, expressions: new Map() }}
    >
      <ResourceCacheContext.Provider value={cache}>{children}</ResourceCacheContext.Provider>
    </GameDataContext.Provider>
  );
  return { cache, ...renderHook(({ state }) => useSceneResources(state), { wrapper, initialProps: { state: blank } }) };
};

describe("useSceneResources", () => {
  it("is not ready until a scene's required resources download, then gives them blob URLs", async () => {
    const { result, rerender } = setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.resources.title).toBe("blob:1");

    rerender({ state: inStage("one") });
    expect(result.current.ready).toBe(false);
    expect(result.current.resources.one).toBe(URLS.one);
    release();
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.resources.one).toBe("blob:2");
  });

  it("gives blob URLs only to cached resources already downloaded, and releases URLs two scene changes on", async () => {
    release();
    const { result, rerender, cache } = setup();
    await waitFor(() => expect(result.current.ready).toBe(true));
    await cache.blob("two");

    rerender({ state: inStage("two") });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.resources.two).toMatch(/^blob:/);
    expect(result.current.resources.later).toBe(URLS.later);
    expect(revoked).toEqual([]); // the title may still be fading out

    rerender({ state: inStage("one") });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(revoked).toEqual(["blob:1"]);
  });

  it("lets the cache forget a resource without a checksum once no scene on screen lists it", async () => {
    release();
    const { result, rerender, cache } = setup(["title"]);
    rerender({ state: inStage("one") });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(cache.isDownloaded("one")).toBe(true);
    expect(cache.isDownloaded("title")).toBe(true);

    rerender({ state: inStage("two") });
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(cache.isDownloaded("one")).toBe(false); // held only in memory, so let go
    expect(cache.isDownloaded("title")).toBe(true); // checksummed, so kept
  });
});
