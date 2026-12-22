import { describe, expect, it, vi } from "vitest";
import { layoutCaricatures } from "../src/components/core/scene/Caricature";
import { layoutCaricature, type CaricaturePart } from "../src/components/core/scene/CaricatureLayout";

/** The sample caricature's parts, at their images' natural sizes, attached as the demo attaches them. */
const sample: CaricaturePart[] = [
  { role: "torso", width: 124, height: 247 },
  { role: "head-bottom", width: 126, height: 64, attach: "torso top", offset: "0 -24" },
  { role: "head-top", width: 126, height: 63, attach: "head-bottom top", offset: "0 -2" },
  { role: "arm", width: 44, height: 188, attach: "torso left", offset: "-18 3" },
  { id: "right-arm", role: "arm", width: 44, height: 188, attach: "torso right", offset: "17 3" },
  { role: "leg", width: 138, height: 163, attach: "torso bottom", offset: "0 28" },
];

describe("layoutCaricature", () => {
  it("assembles the sample to the size of its assembled drawing, 247 by 591", () => {
    const layout = layoutCaricature(sample);
    if (typeof layout === "string") throw new Error(layout);
    expect(layout.aspectRatio).toBeCloseTo(247 / 591);
    const [torso, headBottom, headTop, left, right, legs] = layout.parts;
    // The left arm sets the left edge, the head-top the top
    expect(left.left).toBeCloseTo(0);
    expect(headTop.top).toBeCloseTo(0);
    expect(torso.left).toBeCloseTo((100 * 62) / 247);
    expect(torso.top).toBeCloseTo((100 * 153) / 591);
    expect(headBottom.top + headBottom.height).toBeCloseTo((100 * (153 - 24)) / 591);
    expect(right.left + right.width).toBeCloseTo(100);
    expect(legs.top + legs.height).toBeCloseTo(100);
  });

  it("pivots each part where it attaches, and swings arms outwards on both sides", () => {
    const layout = layoutCaricature(sample);
    if (typeof layout === "string") throw new Error(layout);
    expect(layout.parts.map(({ pivot, side }) => [pivot, side])).toEqual([
      ["50% 50%", 1],
      ["50% 100%", 1],
      ["50% 100%", 1],
      ["100% 0%", 1],
      ["0% 0%", -1],
      ["50% 0%", 1],
    ]);
  });

  it("centres parts on the top and bottom, and top-aligns them on the sides", () => {
    const layout = layoutCaricature([
      { role: "torso", width: 10, height: 10 },
      { role: "head-bottom", width: 4, height: 5, attach: "torso top" },
      { role: "arm", width: 5, height: 5, attach: "torso right" },
    ]);
    expect(layout).toEqual({
      aspectRatio: 1,
      parts: [
        { left: 0, top: (100 * 5) / 15, width: (100 * 10) / 15, height: (100 * 10) / 15, pivot: "50% 50%", side: 1 },
        { left: (100 * 3) / 15, top: 0, width: (100 * 4) / 15, height: (100 * 5) / 15, pivot: "50% 100%", side: 1 },
        {
          left: (100 * 10) / 15,
          top: (100 * 5) / 15,
          width: (100 * 5) / 15,
          height: (100 * 5) / 15,
          pivot: "0% 0%",
          side: -1,
        },
      ],
    });
  });

  it("places a mirrored part so its flip, which turns about its pivot, lands it in place, pivoting at the shoulder", () => {
    const parts = [
      { role: "torso", width: 10, height: 10 },
      { role: "arm", width: 5, height: 5, attach: "torso right" },
    ];
    const plain = layoutCaricature(parts);
    const mirrored = layoutCaricature([parts[0], { ...parts[1], mirror: true }]);
    if (typeof plain === "string" || typeof mirrored === "string") throw new Error("no layout");
    expect(mirrored.aspectRatio).toBe(plain.aspectRatio);
    expect(mirrored.parts[1].left).toBeCloseTo(plain.parts[1].left - plain.parts[1].width);
    expect(mirrored.parts[1].pivot).toBe("100% 0%");
  });

  it("lays out parts listed in any order, attached by role or by id", () => {
    const shuffled = [sample[5], sample[2], sample[4], sample[0], sample[3], sample[1]];
    const inOrder = layoutCaricature(sample);
    const layout = layoutCaricature(shuffled);
    if (typeof layout === "string" || typeof inOrder === "string") throw new Error("no layout");
    expect(layout.parts[1]).toEqual(inOrder.parts[2]);
    const onArm = layoutCaricature([...sample, { role: "leg", width: 10, height: 10, attach: "#right-arm bottom" }]);
    expect(typeof onArm).toBe("object");
  });

  it.each([
    [[{ role: "tail", width: 1, height: 1 }], 'data-role="tail" should be one of'],
    [[{ role: "torso", width: 1, height: 1, attach: "leg top" }], "0 parts have no data-attach"],
    [
      [
        { role: "torso", width: 1, height: 1 },
        { role: "leg", width: 1, height: 1 },
      ],
      "2 parts have no data-attach",
    ],
    [[...sample, { role: "leg", width: 1, height: 1, attach: "neck top" }], 'names "neck", which no part is'],
    [[...sample, { role: "leg", width: 1, height: 1, attach: "arm bottom" }], 'names "arm", which 2 parts are'],
    [[...sample, { role: "leg", width: 1, height: 1, attach: "torso under" }], 'data-attach="torso under" should be'],
    [[...sample, { role: "leg", width: 1, height: 1, attach: "torso" }], 'data-attach="torso" should be'],
    [[...sample, { role: "leg", width: 1, height: 1, attach: "torso top", offset: "3" }], 'data-offset="3" should be'],
    [
      [
        { role: "torso", width: 1, height: 1 },
        { id: "a", role: "arm", width: 1, height: 1, attach: "#b left" },
        { id: "b", role: "arm", width: 1, height: 1, attach: "#a left" },
      ],
      "goes round in a circle",
    ],
  ])("says why it can't lay out %j", (parts, reason) => {
    expect(layoutCaricature(parts)).toContain(reason);
  });
});

/** An image part whose natural size is set, as if it had loaded. */
const loaded = (image: HTMLImageElement, width: number, height: number) => {
  Object.defineProperty(image, "complete", { value: true });
  Object.defineProperty(image, "naturalWidth", { value: width });
  Object.defineProperty(image, "naturalHeight", { value: height });
};

/** A caricature of a torso and an arm, mirrored, in a template body. */
const caricature = () => {
  const body = document.createElement("div");
  body.innerHTML = `<div id="npc" data-caricature>
      <img data-role="torso" />
      <img data-role="arm" data-attach="torso left" data-mirror />
    </div>`;
  const [torso, arm] = body.querySelectorAll("img");
  return { body, torso, arm, figure: body.querySelector<HTMLElement>("#npc")! };
};

describe("layoutCaricatures", () => {
  it("sizes the caricature and its parts once every image has loaded", () => {
    const { body, torso, arm, figure } = caricature();
    loaded(torso, 30, 40);
    layoutCaricatures(body);
    expect(figure.style.aspectRatio).toBe("");

    loaded(arm, 10, 20);
    layoutCaricatures(body);
    expect(figure.style.aspectRatio).toBe("1 / 1");
    // Mirrored, its box sits a width to the right with its pivot on its left, so the flip lands it back in place
    expect(arm.style.left).toBe("25%");
    expect(arm.style.width).toBe("25%");
    expect(arm.style.height).toBe("50%");
    expect(arm.style.transformOrigin).toBe("0% 0%");
    expect(arm.style.getPropertyValue("scale")).toBe("-1 1");
    expect(arm.style.getPropertyValue("--caricature-jerk")).toBe("700ms");
    expect(torso.style.left).toBe("25%");
  });

  it("warns once of a caricature it can't lay out, and leaves it as it is", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { body, torso, arm, figure } = caricature();
    arm.removeAttribute("data-attach");
    loaded(torso, 30, 40);
    loaded(arm, 10, 20);
    layoutCaricatures(body);
    layoutCaricatures(body);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("#npc: 2 parts have no data-attach"));
    expect(figure.style.aspectRatio).toBe("");
    warn.mockRestore();
  });
});
