import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { styleShorthandWarnings } from "../scripts/style-checks.ts";

describe("styleShorthandWarnings", () => {
  it("reports a shorthand mixed with its longhands: where, which keys, the impact and both fixes", () => {
    const game = {
      scenes: [{ backgroundStyle: { background: "black", backgroundImage: "url(a.png)", backgroundSize: "cover" } }],
    };

    const [warning, ...others] = styleShorthandWarnings(game);

    expect(others).toEqual([]);
    expect(warning.path).toBe("scenes[0].backgroundStyle");
    expect(warning.message).toContain('the shorthand "background" together with backgroundImage, backgroundSize');
    expect(warning.message).toContain("may stop applying");
    expect(warning.message).toContain(
      'replace "background" with the longhand you meant (eg. backgroundColor: "black")',
    );
    expect(warning.message).toContain('or put everything in "background" alone');
  });

  it("finds style objects at any depth, one warning for each shorthand mixed", () => {
    const game = { stages: [{ hud: { textStyle: { margin: 0, marginTop: 4, font: "x", fontSize: 3 } } }] };

    expect(styleShorthandWarnings(game).map(({ path, message }) => [path, message.split(" together")[0]])).toEqual([
      ["stages[0].hud.textStyle", 'sets the shorthand "margin"'],
      ["stages[0].hud.textStyle", 'sets the shorthand "font"'],
    ]);
  });

  it("allows a shorthand alone, longhands alone, and properties the shorthand doesn't set", () => {
    const game = {
      aStyle: { background: "black" },
      bStyle: { backgroundColor: "black", backgroundImage: "url(a.png)" },
      cStyle: { border: "1px solid", borderRadius: 4 },
      dStyle: { flex: 1, flexDirection: "row" },
      styles: { background: "black", backgroundImage: "url(a.png)" },
    };

    expect(styleShorthandWarnings(game)).toEqual([]);
  });

  it.each(["magic-trifle", "party-games", "rules-demo"])("finds nothing in %s", (name) => {
    const game: unknown = JSON.parse(readFileSync(`public/games/${name}.json`, "utf8"));

    expect(styleShorthandWarnings(game)).toEqual([]);
  });
});
