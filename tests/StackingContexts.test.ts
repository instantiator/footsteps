import { describe, expect, it } from "vitest";
import { stackingContextOf, stackingContextWarning } from "../src/components/core/layout/StackingContexts";

/** A layer holding a wrapper with the given inline style around a floor item; jsdom computes inline styles only. */
const wrapped = (style: string, parentStyle = "") => {
  const layer = document.createElement("div");
  layer.innerHTML = `<div style="${parentStyle}"><div id="wrapper" style="${style}"><p class="post" data-floor-y="50"></p></div></div>`;
  document.body.append(layer);
  const item = layer.querySelector(".post")!;
  return { layer, item, found: stackingContextOf(item, layer) };
};

describe("stackingContextOf", () => {
  it.each([
    ["opacity: 0.5", "opacity"],
    ["transform: rotate(5deg)", "transform"],
    ["filter: blur(2px)", "filter"],
    ["isolation: isolate", "isolation"],
    ["mix-blend-mode: multiply", "mix-blend-mode"],
    ["will-change: transform", "will-change"],
    ["contain: paint", "contain"],
    ["position: relative; z-index: 2", "z-index"],
  ])("finds %s", (style, property) => {
    const { found } = wrapped(style);
    expect(found?.property).toBe(property);
    expect(found?.ancestor.id).toBe("wrapper");
  });

  it("finds a z-index on a flex item, though it isn't positioned", () => {
    expect(wrapped("z-index: 2", "display: flex").found?.property).toBe("z-index");
  });

  it("finds nothing where no ancestor forms a stacking context, such as a z-index without a position", () => {
    expect(wrapped("z-index: 2; opacity: 1; will-change: left").found).toBeUndefined();
  });

  it("stops at the layer, which may form one itself", () => {
    const { layer, item } = wrapped("");
    layer.style.isolation = "isolate";
    expect(stackingContextOf(item, layer)).toBeUndefined();
  });
});

describe("stackingContextWarning", () => {
  it("names the ancestor and the item by id, else first class, else tag", () => {
    const { found, item } = wrapped("opacity: 0.5");
    expect(stackingContextWarning(found!, item)).toBe(
      "div#wrapper sets opacity, so p.post can't sort among the players: move it onto the item itself",
    );
    item.className = "";
    expect(stackingContextWarning({ ancestor: found!.ancestor, property: "filter" }, item)).toMatch(
      /^div#wrapper sets filter, so p can't/,
    );
  });
});
