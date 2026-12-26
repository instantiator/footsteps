import type { IncomingMessage, ServerResponse } from "node:http";

/** The largest progress body the relay accepts. */
const MAX_BODY_BYTES = 16 * 1024;

/** How long a guide waits before reconnecting after its stream drops, as SSE's `retry` tells it. */
const RETRY_MS = 30_000;

/** A game id the relay accepts: letters, digits, `_` and `-`. */
const GAME_ID = /^[\w-]+$/;

/** Reads a request's body, up to `limit` bytes; undefined if it is longer. */
const readBody = (req: IncomingMessage, limit: number): Promise<string | undefined> =>
  new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    req.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size <= limit) chunks.push(chunk);
    });
    req.on("end", () => resolve(size > limit ? undefined : Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });

/** Whether a body is a JSON object, as a game's progress is. */
const isJsonObject = (body: string): boolean => {
  try {
    const value: unknown = JSON.parse(body);
    return typeof value === "object" && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
};

/** Ends a response with a status and no body. */
const answer = (res: ServerResponse, status: number): void => {
  res.writeHead(status).end();
};

/**
 * A connect handler that relays each game's progress from the game to its guides, on the device serving the game:
 * - `POST {base}api/{game}/progress` stores the game's progress (a JSON object) and sends it to its listeners;
 * - `GET` on the same path is a Server-Sent Events stream of it: the latest at once, if any, then each update;
 * - `GET {base}api/address` gives `{ urls }`, the server's addresses on the local network, for the guide's QR code.
 *
 * Other requests pass through. `ponytail:` progress is kept in memory, so it is lost when the server stops, until the
 * game next changes; and anyone on the network can post it, which is fine for a family game on a home network.
 * @param networkUrls the server's local network addresses, read when asked, as the server only knows them once listening
 */
export function progressRelay(base: string, networkUrls: () => string[]) {
  const latest = new Map<string, string>();
  const listeners = new Map<string, Set<ServerResponse>>();
  const pattern = new RegExp(`^${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}api/([^/]+)/progress$`);

  const send = (res: ServerResponse, data: string) => res.write(`data: ${data}\n\n`);

  const listen = (game: string, req: IncomingMessage, res: ServerResponse) => {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" });
    res.write(`retry: ${RETRY_MS}\n\n`);
    const progress = latest.get(game);
    if (progress !== undefined) send(res, progress);
    const set = listeners.get(game) ?? new Set();
    listeners.set(game, set.add(res));
    req.on("close", () => set.delete(res));
  };

  const store = async (game: string, req: IncomingMessage, res: ServerResponse) => {
    const body = await readBody(req, MAX_BODY_BYTES);
    if (body === undefined) return answer(res, 413);
    if (!isJsonObject(body)) return answer(res, 400);
    const progress = JSON.stringify(JSON.parse(body));
    latest.set(game, progress);
    listeners.get(game)?.forEach((listener) => send(listener, progress));
    answer(res, 204);
  };

  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const pathname = (req.url ?? "/").split("?")[0];
    if (pathname === `${base}api/address` && req.method === "GET") {
      res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ urls: networkUrls() }));
      return;
    }
    const game = pattern.exec(pathname)?.[1];
    if (game === undefined) return next();
    if (!GAME_ID.test(game)) return answer(res, 400);
    if (req.method === "GET") return listen(game, req, res);
    if (req.method === "POST") {
      store(game, req, res).catch(() => answer(res, 400));
      return;
    }
    answer(res, 405);
  };
}
