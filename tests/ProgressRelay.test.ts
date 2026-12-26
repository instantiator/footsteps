import { http, passthrough } from "msw";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { progressRelay } from "../scripts/progress-relay.ts";
import { server as mocks } from "./mocks/server";

let server: Server;
let origin: string;

beforeEach(async () => {
  const relay = progressRelay("/", () => ["http://192.168.1.2:4173/"]);
  server = createServer((req, res) => relay(req, res, () => res.writeHead(404).end("next")));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  // The relay is real: let its requests through the mock server
  mocks.use(http.all(`${origin}/*`, () => passthrough()));
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

/** Posts a body to a game's progress. */
const post = (game: string, body: string) => fetch(`${origin}/api/${game}/progress`, { method: "POST", body });

/** Opens a game's progress stream, and reads its events' data as they come, until aborted. */
const listen = async (game: string) => {
  const abort = new AbortController();
  const response = await fetch(`${origin}/api/${game}/progress`, { signal: abort.signal });
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  /** The next event's data, or its `retry` line. */
  const next = async (): Promise<string> => {
    while (!buffer.includes("\n\n")) {
      const { value, done } = await reader.read();
      if (done) throw new Error("stream ended");
      buffer += value;
    }
    const [event, ...rest] = buffer.split("\n\n");
    buffer = rest.join("\n\n");
    return event;
  };
  return { response, next, close: () => abort.abort() };
};

describe("progress relay", () => {
  it("streams the latest progress at once, then each update", async () => {
    expect((await post("game-1", '{"stageId":"a"}')).status).toBe(204);

    const stream = await listen("game-1");
    expect(stream.response.headers.get("content-type")).toBe("text/event-stream");
    expect(await stream.next()).toBe("retry: 30000");
    expect(await stream.next()).toBe('data: {"stageId":"a"}');

    await post("game-1", '{"stageId":"b"}');
    expect(await stream.next()).toBe('data: {"stageId":"b"}');
    stream.close();
  });

  it("gives a guide joining late the latest progress, and keeps games apart", async () => {
    const early = await listen("game-1");
    await early.next();
    await post("game-1", '{"n":1}');
    await post("game-1", '{"n":2}');
    await post("game-2", '{"n":3}');

    const late = await listen("game-1");
    await late.next();
    expect(await late.next()).toBe('data: {"n":2}');
    expect([await early.next(), await early.next()]).toEqual(['data: {"n":1}', 'data: {"n":2}']);
    early.close();
    late.close();
  });

  it("refuses a bad game id, a body that isn't a JSON object, one too big, and other methods", async () => {
    expect((await post("bad.id", "{}")).status).toBe(400);
    expect((await post("game-1", "not json")).status).toBe(400);
    expect((await post("game-1", "[1, 2]")).status).toBe(400);
    expect((await post("game-1", JSON.stringify({ big: "x".repeat(17 * 1024) }))).status).toBe(413);
    expect((await fetch(`${origin}/api/game-1/progress`, { method: "PUT", body: "{}" })).status).toBe(405);
  });

  it("gives the server's network addresses", async () => {
    const response = await fetch(`${origin}/api/address`);
    expect(await response.json()).toEqual({ urls: ["http://192.168.1.2:4173/"] });
  });

  it("passes other requests on", async () => {
    expect(await (await fetch(`${origin}/game/game-1/guide`)).text()).toBe("next");
    expect(await (await fetch(`${origin}/api/game-1/other`)).text()).toBe("next");
  });
});
