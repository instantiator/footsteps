import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { templateMessages } from "../src/components/core/logic/TemplateChecks";

describe("templateMessages", () => {
  it("reports data-depth as a problem", () => {
    expect(templateMessages('<div data-depth="3"></div>', true).problems).toEqual([
      expect.stringContaining("data-depth is no longer supported"),
    ]);
  });

  it("warns of data-fill-width on a side wall", () => {
    expect(templateMessages('<div class="left-wall" data-fill-width></div>', true).warnings).toEqual([
      expect.stringContaining("data-fill-width does nothing here"),
    ]);
  });

  it("warns of a floor item in a scene that never shows in 2.5D", () => {
    expect(templateMessages('<div data-floor-y="50"></div>', false).warnings).toEqual([
      expect.stringContaining("data-floor-* does nothing here"),
    ]);
  });

  it("finds nothing wrong with a clean 2.5D template", () => {
    const text =
      '<div class="floor-background"></div><div class="rear-wall" data-fill-width></div><div data-floor-y="50"></div>';
    expect(templateMessages(text, true)).toEqual({ problems: [], warnings: [] });
  });

  it.each(readdirSync("docs/tutorials/samples"))("finds nothing wrong with the sample %s", (name) => {
    const text = readFileSync(`docs/tutorials/samples/${name}`, "utf8");
    expect(templateMessages(text, true)).toEqual({ problems: [], warnings: [] });
  });
});

describe("wall extents", () => {
  it("warns of an extent on a surface it doesn't shape, and of one it can't read", () => {
    expect(templateMessages('<div class="rear-wall" data-extent-rear="horizon"></div>', true).warnings).toEqual([
      "data-extent-rear does nothing here: it only sets how far back a side wall or background reaches",
    ]);
    expect(templateMessages('<div class="left-wall" data-extent-rear="far"></div>', true).warnings).toEqual([
      'data-extent-rear="far" is ignored: give a number of floor units, or horizon or rear-wall',
    ]);
  });

  it("takes numbers and each attribute's keywords", () => {
    const html = `<div class="left-wall" data-extent-rear="rear-wall" data-extent-front="fill"></div>
      <div class="rear-wall" data-extent-left="left-wall" data-extent-right="12.5"></div>`;
    expect(templateMessages(html, true).warnings).toEqual([]);
  });
});

describe("QR position attributes", () => {
  it("accepts whole-number indexes and patterns that compile", () => {
    const text = '<p data-qr-position-index="-1"></p><p data-qr-position-match="/^door/i"></p>';
    expect(templateMessages(text, false).problems).toEqual([]);
  });

  it("rejects an index that isn't a whole number, and a pattern that doesn't compile", () => {
    const text = '<p data-qr-position-index="first"></p><p data-qr-position-match="/(/"></p>';
    const problems = templateMessages(text, false).problems;
    expect(problems[0]).toMatch(/data-qr-position-index="first" must be a whole number/);
    expect(problems[1]).toMatch(/data-qr-position-match="\/\(\/" doesn't compile/);
  });
});
