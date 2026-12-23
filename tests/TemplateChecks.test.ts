import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { templateMessages } from "../src/components/core/logic/TemplateChecks";

/** The layer a sample file is for, from its name, such as `fence.interaction.html`. */
const sampleLayer = (name: string) =>
  (["background", "interaction", "overlay"] as const).find((layer) => name.endsWith(`.${layer}.html`));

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

  it("splits every sample into files named for their layers", () => {
    expect(readdirSync("docs/tutorials/samples").filter((name) => !sampleLayer(name))).toEqual([]);
  });

  it.each(readdirSync("docs/tutorials/samples"))("finds nothing wrong with the sample %s, in its layer", (name) => {
    const text = readFileSync(`docs/tutorials/samples/${name}`, "utf8");
    expect(templateMessages(text, true, sampleLayer(name))).toEqual({ problems: [], warnings: [] });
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

describe("caricatures", () => {
  /** A caricature with a torso and the given parts after it. */
  const caricature = (parts: string, id = ' id="alien"') =>
    `<div${id} data-caricature><img data-role="torso" src="{{resources.torso}}" />${parts}</div>`;

  it("finds nothing wrong with parts that attach, by role or id, with offsets", () => {
    const parts =
      '<img id="arm-l" data-role="arm" data-attach="torso left" data-offset="-18 3" />' +
      '<img data-role="leg" data-attach="#arm-l bottom" data-mirror />';
    expect(templateMessages(caricature(parts), true)).toEqual({ problems: [], warnings: [] });
  });

  it.each([
    ['<img data-role="tail" data-attach="torso top" />', 'data-role="tail" should be one of'],
    ['<img data-role="arm" />', "2 parts have no data-attach"],
    ['<img data-role="arm" data-attach="neck left" />', 'names "neck", which no part is'],
    ['<img data-role="arm" data-attach="torso under" />', 'data-attach="torso under" should be'],
    ['<img data-role="arm" data-attach="torso left" data-offset="x" />', 'data-offset="x" should be two numbers'],
  ])("reports a caricature whose parts can't be laid out: %s", (parts, reason) => {
    expect(templateMessages(caricature(parts), true).problems).toEqual([expect.stringMatching(`^#alien: .*${reason}`)]);
  });

  it("checks each caricature's parts apart from the next one's, and warns of one without an id", () => {
    const text = caricature("") + caricature('<img data-role="arm" data-attach="torso right" />', "");
    expect(templateMessages(text, false)).toEqual({
      problems: [],
      warnings: [expect.stringContaining("a caricature has no id")],
    });
  });
});

describe("wrappers of floor areas", () => {
  const warningsOf = (text: string) => templateMessages(text, true).warnings;
  const warning = (label: string) =>
    `${label} wraps floor areas, so give it class="noClicks", or it takes feet and clicks from them`;

  it("warns once about each wrapper that would take feet and clicks from its floor areas", () => {
    const text =
      '<section id="room"><div class="tiles"><div data-floor-area="0 0 50 50"></div><br>' +
      '<div data-floor-area="50 0 100 50"></div></div></section>';
    expect(warningsOf(text)).toEqual([warning("#room"), warning('<div class="tiles">')]);
  });

  it("lets noClicks wrappers, closed wrappers, and wrapped floor items pass", () => {
    const text =
      '<div class="noClicks x"><div data-floor-area="0 0 50 50"></div></div>' +
      '<div id="closed"><img src="a.png" /></div><div data-floor-area="0 50 100 100"></div>' +
      '<div id="items"><div data-floor-y="40"></div></div>';
    expect(warningsOf(text)).toEqual([]);
  });

  it("doesn't warn outside 2.5D, where floor areas are already warned about", () => {
    expect(templateMessages('<div><div data-floor-area="0 0 1 1"></div></div>', false).warnings).not.toContain(
      warning("<div>"),
    );
  });
});
