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

  it("accepts motion attributes in range, and templated ones", () => {
    const text = caricature("").replace(
      "data-caricature",
      'data-caricature data-bounce-factor="0.5" data-lean-factor="{{data.lean}}" data-lean-every-ms="800" data-quiet-threshold="-35" data-talk-animation-mirror',
    );
    expect(templateMessages(text, true)).toEqual({ problems: [], warnings: [] });
  });

  it.each([
    ['data-bounce-factor="1.5"', 'data-bounce-factor="1.5" should be a number from 0 to 1'],
    ['data-lean-factor="lots"', 'data-lean-factor="lots" should be a number from 0 to 1'],
    ['data-quiet-ms="0"', 'data-quiet-ms="0" should be more than 0 ms'],
    ['data-quiet-threshold=""', 'data-quiet-threshold="" should be a number'],
  ])("reports a motion attribute that can't work: %s", (attribute, problem) => {
    const text = caricature("").replace("data-caricature", `data-caricature ${attribute}`);
    expect(templateMessages(text, true).problems).toEqual([`#alien: ${problem}`]);
  });

  it("checks each caricature's parts apart from the next one's, and warns of one without an id", () => {
    const text = caricature("") + caricature('<img data-role="arm" data-attach="torso right" />', "");
    expect(templateMessages(text, false)).toEqual({
      problems: [],
      warnings: [expect.stringContaining("a caricature has no id")],
    });
  });
});

describe("pointer classes", () => {
  const warning = (name: string) =>
    `class="${name}" is no longer needed: scenes let the pointer through everything but controls, takesClicks and the elements rules watch; remove it`;

  it.each([true, false])("warns that noClicks and childClicksOnly are no longer needed (2.5D: %s)", (can25D) => {
    const text = '<div class="noClicks x"><div class="childClicksOnly"></div><div class="takesClicks"></div></div>';
    expect(templateMessages(text, can25D).warnings).toEqual([warning("noClicks"), warning("childClicksOnly")]);
  });
});

describe("layers", () => {
  const problemsIn = (text: string, layer: "background" | "interaction" | "overlay", can25D = true) =>
    templateMessages(text, can25D, layer).problems;

  it.each([
    ['<div data-floor-y="40"></div>', "background", "a floor item (data-floor-y) is in backgroundTemplate"],
    ['<div data-floor-y="40"></div>', "overlay", "a floor item (data-floor-y) is in overlayTemplate"],
    ['<div class="rear-wall"></div>', "background", "a wall or screen-foreground is in backgroundTemplate"],
    ['<div class="screen-foreground"></div>', "overlay", "a wall or screen-foreground is in overlayTemplate"],
    ['<div data-floor-area="0 0 9 9"></div>', "interaction", "a floor area or background surface is in interaction"],
    ['<div class="floor-background"></div>', "overlay", "a floor area or background surface is in overlayTemplate"],
  ] as const)("%s in %s is a problem that says where it goes", (text, layer, start) => {
    expect(problemsIn(text, layer)).toEqual([expect.stringContaining(start)]);
  });

  it("says which template to move it to, and why", () => {
    expect(problemsIn('<div data-floor-y="40"></div>', "overlay")).toEqual([
      "a floor item (data-floor-y) is in overlayTemplate: move it to interactionTemplate, as only there does it sort among the players",
    ]);
  });

  it("finds nothing wrong with each kind in its own layer, or with plain HTML anywhere", () => {
    expect(problemsIn('<div data-floor-y="40"></div><div class="left-wall"></div><p>Hi</p>', "interaction")).toEqual(
      [],
    );
    expect(
      problemsIn('<div data-floor-area="0 0 9 9"></div><div class="horizon-background"></div>', "background"),
    ).toEqual([]);
    expect(problemsIn("<p>Score</p><button>Go</button>", "overlay")).toEqual([]);
  });

  it("in 2D the floor warnings still apply, and no layer problems", () => {
    const { problems, warnings } = templateMessages('<div data-floor-y="40"></div>', false, "overlay");
    expect(problems).toEqual([]);
    expect(warnings).toEqual(["data-floor-* does nothing here, as this scene never shows in 2.5D"]);
  });
});

describe("stacking contexts", () => {
  const problemsOf = (text: string) => templateMessages(text, true, "interaction").problems;

  it("errors on an inline opacity on a floor item's ancestor", () => {
    expect(
      problemsOf('<div id="room" style="opacity: 0.5"><div><img id="post" data-floor-y="40" /></div></div>'),
    ).toEqual(["div#room sets opacity, so img#post can't sort among the players: move it onto the item itself"]);
  });

  it.each([
    ["transform: scale(2)", "transform"],
    ["filter: blur(1px)", "filter"],
    ["isolation: isolate", "isolation"],
    ["position: relative; z-index: 3", "z-index"],
  ])("errors on %s", (style, property) => {
    expect(
      problemsOf(`<section class="band" style="${style}"><i class="post" data-floor-y="9"></i></section>`),
    ).toEqual([`section.band sets ${property}, so i.post can't sort among the players: move it onto the item itself`]);
  });

  it("lets the same styles pass on the item itself, on a closed sibling, when they do nothing, or a z-index unpositioned", () => {
    const text =
      '<div style="opacity: 1; transform: none; z-index: 2"><div data-floor-y="1" style="opacity: 0.5"></div></div>' +
      '<div style="opacity: 0.5"></div><div data-floor-y="2"></div>';
    expect(problemsOf(text)).toEqual([]);
  });

  it("only checks the interaction layer, where floor items sort", () => {
    expect(templateMessages('<div style="opacity: 0.5"><p>Score</p></div>', true, "overlay").problems).toEqual([]);
  });
});

describe("player attachments", () => {
  it("accepts a torso attachment on a template", () => {
    const text = '<template data-player-attachment="torso"><img class="jetpack"></template>';
    expect(templateMessages(text, true).problems).toEqual([]);
  });

  it("rejects one on another element, or at a place on the body there isn't", () => {
    expect(templateMessages('<div data-player-attachment="torso"></div>', true).problems).toEqual([
      "data-player-attachment goes on a <template>, not a <div>",
    ]);
    expect(templateMessages('<template data-player-attachment="knee"></template>', true).problems).toEqual([
      `data-player-attachment="knee" isn't a place on the body: use torso`,
    ]);
  });
});
