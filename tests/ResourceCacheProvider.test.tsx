import { render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import ResourceCacheProvider from "../src/providers/ResourceCacheProvider";
import { challenge, game, stage } from "./data/GameBuilders";

afterEach(() => vi.unstubAllGlobals());

it("downloads only the listed resources with a checksum when the game is chosen", async () => {
  const fetched: string[] = [];
  vi.stubGlobal("caches", undefined);
  vi.stubGlobal("fetch", async (url: string) => {
    fetched.push(url);
    return new Response(url);
  });
  const data = game([], [stage("one", [challenge("a")])]);
  data.stages[0].challenges[0].scenes[0].cachedResources = ["disk", "memory"];
  data.resources = {
    disk: { type: "local", target: "disk.mp4", sha256: "0".repeat(64) },
    memory: { type: "local", target: "memory.mp4" },
  };
  render(
    <ResourceCacheProvider gameData={data} resources={{ disk: "/disk.mp4", memory: "/memory.mp4" }}>
      <p />
    </ResourceCacheProvider>,
  );
  await vi.waitFor(() => expect(fetched).toEqual(["/disk.mp4"]));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(fetched).toEqual(["/disk.mp4"]);
});
