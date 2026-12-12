import { describe, expect, it } from "vitest";
import type { GameSource } from "../src/entities/GameSource";
import { resolveTemplateURL } from "../src/providers/GameContentCacheHook";
import { simpleRepository } from "./data/SampleGameState";

const local: GameSource = { type: "LocalRepository", path: "game-repository.json" };
const remote: GameSource = { type: "RemoteRepository", src: new URL("https://example.com/games/repo.json") };
const raw: GameSource = { type: "RawRepository", repository: simpleRepository };

/** Where a referenced game's own file is, which its relative templates resolve against. */
const gameBase = "https://example.com/games/one/";

describe("resolveTemplateURL", () => {
  it("resolves local sources against the site, and relative ones against the game's directory", () => {
    const site = new URL(import.meta.env.BASE_URL, window.location.origin);
    expect(resolveTemplateURL("local", "games/t.html", local, gameBase)).toBe(new URL("games/t.html", site).toString());
    expect(resolveTemplateURL("relative", "t.html", local, gameBase)).toBe("https://example.com/games/one/t.html");
  });

  it("resolves parent-directory paths against the game's directory", () => {
    expect(resolveTemplateURL("relative", "../t.html", remote, gameBase)).toBe("https://example.com/games/t.html");
  });

  it("rejects local sources from a remote repository", () => {
    expect(() => resolveTemplateURL("local", "t.html", remote, gameBase)).toThrow("does not support local");
  });

  it("rejects local sources from a raw repository, and relative ones from a game with no location", () => {
    expect(() => resolveTemplateURL("local", "t.html", raw, undefined)).toThrow(
      "Raw repository does not support local",
    );
    expect(() => resolveTemplateURL("relative", "t.html", raw, undefined)).toThrow(
      "Raw repository does not support relative",
    );
  });
});
