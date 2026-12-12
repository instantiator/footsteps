import { describe, expect, it } from "vitest";
import { getBaseURL } from "../src/util/ObjectUtils";
import { resolveResources } from "../src/util/ResourceUtils";

describe("resolveResources", () => {
  const gameBase = "https://example.com/games/one/";

  it("resolves relative targets against the game's directory, local ones against the site, and urls as given", () => {
    expect(
      resolveResources(
        {
          beside: { type: "relative", target: "beside.png" },
          shared: { type: "relative", target: "../shared/pic.png" },
          site: { type: "local", target: "games/pic.png" },
          remote: { type: "url", target: "https://cdn.example.org/pic.png" },
        },
        gameBase,
      ),
    ).toEqual({
      beside: "https://example.com/games/one/beside.png",
      shared: "https://example.com/games/shared/pic.png",
      site: new URL("games/pic.png", getBaseURL()).toString(),
      remote: "https://cdn.example.org/pic.png",
    });
  });

  it("throws for a relative target when the game has no location", () => {
    expect(() => resolveResources({ beside: { type: "relative", target: "beside.png" } }, undefined)).toThrow(
      "does not support relative",
    );
  });
});
