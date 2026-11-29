/** A resource the cache can download: its resolved URL, and its checksum if the data gives one. */
export interface CacheableResource {
  /** Where to download it from. */
  url: string;
  /** Its SHA-256 in hex; with one, it is kept on disk under this version. */
  sha256?: string;
}

/** Bytes downloaded so far, and the total when the server says. */
export type DownloadProgress = (loaded: number, total: number | undefined) => void;

/** The parts of the Cache API the cache uses, so tests can stand in for it. */
export interface ResourceStorage {
  /** Opens the named cache, creating it if need be. */
  open(name: string): Promise<Pick<Cache, "match" | "put" | "keys" | "delete">>;
}

/** The Cache API store that keeps checksummed resources between visits. */
export const RESOURCE_CACHE_NAME = "footsteps-resources";

/** The Cache API key for one version of a resource: its URL, with its checksum as a query. */
const versionKey = ({ url, sha256 }: CacheableResource): string =>
  `${url}${url.includes("?") ? "&" : "?"}footsteps-sha256=${sha256}`;

/** Downloads a URL as a blob, reporting progress as the body arrives. */
async function download(url: string, onProgress?: DownloadProgress): Promise<Blob> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status} ${response.statusText}`);
  const total = Number(response.headers.get("content-length")) || undefined;
  if (!response.body) return response.blob();
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let loaded = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    chunks.push(part.value);
    loaded += part.value.byteLength;
    onProgress?.(loaded, total);
  }
  return new Blob(chunks, { type: response.headers.get("content-type") ?? "" });
}

/**
 * Downloads a game's resources once each. One with a checksum is kept in the Cache API, under its URL and checksum,
 * so it survives the page and is replaced when the checksum changes; one without is kept in memory for the session
 * (`ponytail:` the HTTP cache may still spare the network; give it a checksum to keep it on disk).
 */
export class ResourceCache {
  /** Blobs in memory, or on their way: in flight, or held because there is no disk copy. */
  private readonly blobs = new Map<string, Promise<Blob>>();
  /** Names known to be downloaded, on disk or in memory. */
  private readonly downloaded = new Set<string>();

  private readonly resources: Record<string, CacheableResource>;
  /** Where checksummed resources are kept; absent where the Cache API isn't (eg. an insecure origin). */
  private readonly storage: ResourceStorage | undefined;

  constructor(resources: Record<string, CacheableResource>, storage: ResourceStorage | undefined = globalThis.caches) {
    this.resources = resources;
    this.storage = storage;
  }

  /** Whether a resource has been downloaded, so getting its blob won't touch the network. */
  isDownloaded(name: string): boolean {
    return this.downloaded.has(name);
  }

  /** The resource's contents: from memory, then disk, then the network. Concurrent calls share one download. */
  blob(name: string, onProgress?: DownloadProgress): Promise<Blob> {
    const resource = this.resources[name];
    if (resource === undefined) return Promise.reject(new Error(`no resource named "${name}"`));
    const held = this.blobs.get(name);
    if (held !== undefined) return held;
    const onDisk = resource.sha256 !== undefined && this.storage !== undefined;
    const fetched = onDisk ? this.fromDisk(resource, onProgress) : download(resource.url, onProgress);
    this.blobs.set(name, fetched);
    fetched.then(
      () => {
        this.downloaded.add(name);
        if (onDisk) this.blobs.delete(name); // disk keeps it; memory only while in flight
      },
      () => this.blobs.delete(name), // let a later call retry
    );
    return fetched;
  }

  /** Lets go of a blob held in memory; a checksummed resource stays on disk. */
  forget(name: string): void {
    if (this.resources[name]?.sha256 === undefined) this.downloaded.delete(name);
    this.blobs.delete(name);
  }

  /** Downloads each resource in turn, in the background; a failure is logged and the rest carry on. */
  async prefetch(names: Iterable<string>): Promise<void> {
    for (const name of names) {
      await this.blob(name).catch((error: unknown) => console.warn(`Couldn't cache resource "${name}":`, error));
    }
  }

  /** Reads a checksummed resource from the Cache API, downloading and storing it (and dropping old versions) if absent. */
  private async fromDisk(resource: CacheableResource, onProgress?: DownloadProgress): Promise<Blob> {
    const store = await this.storage!.open(RESOURCE_CACHE_NAME);
    const key = versionKey(resource);
    const hit = await store.match(key);
    if (hit !== undefined) return hit.blob();
    const blob = await download(resource.url, onProgress);
    const versions = versionKey({ url: resource.url, sha256: "" });
    const stale = (await store.keys()).filter(({ url }) => url.startsWith(versions) && url !== key);
    await Promise.all(stale.map((request) => store.delete(request)));
    await store.put(key, new Response(blob, { headers: { "content-type": blob.type } }));
    return blob;
  }
}
