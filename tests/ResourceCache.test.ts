import { Blob as NodeBlob } from "node:buffer";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RESOURCE_CACHE_NAME, ResourceCache, type ResourceStorage } from "../src/providers/ResourceCache";
import { cachedResourceNames } from "../src/components/core/logic/NamedResets";
import { challenge, game, stage } from "./data/GameBuilders";

/** A Cache API stand-in holding responses by key in memory. */
class FakeCache {
  readonly entries = new Map<string, Response>();
  /** The key's URL, as the Cache API takes a request or a URL. */
  private static url = (key: RequestInfo | URL) => (key instanceof Request ? key.url : String(key));
  match = async (key: RequestInfo | URL) => this.entries.get(FakeCache.url(key))?.clone();
  put = async (key: RequestInfo | URL, response: Response) => void this.entries.set(FakeCache.url(key), response);
  keys = async () => [...this.entries.keys()].map((url) => new Request(url));
  delete = async (key: RequestInfo | URL) => this.entries.delete(FakeCache.url(key));
}

/** A CacheStorage stand-in with one cache, as the resource cache uses. */
const fakeStorage = () => {
  const cache = new FakeCache();
  const open = vi.fn(async (name: string) => {
    expect(name).toBe(RESOURCE_CACHE_NAME);
    return cache;
  });
  const storage: ResourceStorage = { open };
  return { cache, storage };
};

const URL_A = "https://example.com/a.mp4";
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal("Blob", NodeBlob); // jsdom's Blob doesn't survive Node's Response, as the browser's does
  fetchMock = vi.fn(async () => new Response("bytes", { headers: { "content-type": "video/mp4" } }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("ResourceCache", () => {
  it("downloads a checksummed resource once, then reads it from disk, even in a new session", async () => {
    const { storage } = fakeStorage();
    const first = new ResourceCache({ a: { url: URL_A, sha256: "111" } }, storage);
    expect(await (await first.blob("a")).text()).toBe("bytes");
    expect(first.isDownloaded("a")).toBe(true);
    const second = new ResourceCache({ a: { url: URL_A, sha256: "111" } }, storage);
    expect(await (await second.blob("a")).text()).toBe("bytes");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("replaces the stored copy when the checksum changes", async () => {
    const { cache, storage } = fakeStorage();
    await new ResourceCache({ a: { url: URL_A, sha256: "111" } }, storage).blob("a");
    await new ResourceCache({ a: { url: URL_A, sha256: "222" } }, storage).blob("a");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect([...cache.entries.keys()]).toEqual([`${URL_A}?footsteps-sha256=222`]);
  });

  it("keeps a resource without a checksum in memory only, downloading it once", async () => {
    const { cache, storage } = fakeStorage();
    const resources = new ResourceCache({ a: { url: URL_A } }, storage);
    await Promise.all([resources.blob("a"), resources.blob("a")]);
    await resources.blob("a");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(cache.entries.size).toBe(0);
    resources.forget("a");
    expect(resources.isDownloaded("a")).toBe(false);
  });

  it("lets a later call retry a failed download", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 404, statusText: "Not Found" }));
    const resources = new ResourceCache({ a: { url: URL_A } }, undefined);
    await expect(resources.blob("a")).rejects.toThrow("404");
    expect(await (await resources.blob("a")).text()).toBe("bytes");
  });

  it("reports progress as the body arrives, and rejects an unknown name", async () => {
    fetchMock.mockResolvedValueOnce(new Response("12345", { headers: { "content-length": "5" } }));
    const progress = vi.fn();
    await new ResourceCache({ a: { url: URL_A } }, undefined).blob("a", progress);
    expect(progress).toHaveBeenLastCalledWith(5, 5);
    await expect(new ResourceCache({}, undefined).blob("b")).rejects.toThrow('no resource named "b"');
  });

  it("prefetches in turn, carrying on past a failure", async () => {
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const resources = new ResourceCache({ a: { url: URL_A }, b: { url: `${URL_A}?b` } }, undefined);
    await resources.prefetch(["a", "b"]);
    expect(resources.isDownloaded("a")).toBe(false);
    expect(resources.isDownloaded("b")).toBe(true);
    expect(warn).toHaveBeenCalledOnce();
  });
});

describe("cachedResourceNames", () => {
  it("lists each scene's required then cached resources once, reset scenes before their parents", () => {
    const data = game(["game-overview-title"], [stage("one", [challenge("a")])]);
    data.scenes[0].cachedResources = ["intro", "shared"];
    data.resetScenes = { start: { component: data.scenes[0].component, requiredResources: ["mat"] } };
    data.stages[0].challenges[0].scenes[0] = {
      ...data.stages[0].challenges[0].scenes[0],
      requiredResources: ["film"],
      cachedResources: ["shared"],
      resetScene: "start",
    };
    expect(cachedResourceNames(data)).toEqual(["intro", "shared", "mat", "film"]);
  });
});
