import { describe, expect, it, vi } from "vitest";
import { PRESSING_CLASS, pressButton } from "../src/components/core/layout/CameraPress";

/** A button a camera player can press, holding for `ms` if given. */
const button = (ms?: string) => {
  const element = document.createElement("button");
  element.setAttribute("data-camera-press", ms ?? "");
  const click = vi.fn();
  element.addEventListener("click", click);
  return { element, click };
};

describe("pressButton", () => {
  it("fills the ring while a hand is over a button, and stops it when the hand leaves, without pressing", () => {
    const { element, click } = button();
    expect(pressButton("press-over#id:next", "hand-enter", element)).toBe(true);
    expect(element.classList.contains(PRESSING_CLASS)).toBe(true);
    expect(element.style.getPropertyValue("--camera-press-ms")).toBe("1000ms");
    pressButton("press-over#id:next", "hand-exit", element);
    expect(element.classList.contains(PRESSING_CLASS)).toBe(false);
    expect(click).not.toHaveBeenCalled();
  });

  it("presses a button once a hand has been held over it, and takes the hold from its attribute", () => {
    const { element, click } = button("400");
    pressButton("press-over#id:next", "hand-enter", element);
    expect(element.style.getPropertyValue("--camera-press-ms")).toBe("400ms");
    pressButton("press-held#id:next", "hand-enter", element);
    expect(click).toHaveBeenCalledOnce();
    expect(element.classList.contains(PRESSING_CLASS)).toBe(false);
    pressButton("press-held#id:next", "hand-exit", element);
    expect(click).toHaveBeenCalledOnce();
  });

  it("leaves a rule's target to its rule", () => {
    expect(pressButton("overview:x#0#id:door", "hand-enter", document.createElement("div"))).toBe(false);
  });
});
