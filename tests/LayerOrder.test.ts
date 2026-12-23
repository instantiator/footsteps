import { describe, expect, it } from "vitest";
import { LAYER_ORDER, LAYER_ORDER_PROPERTIES } from "../src/components/core/layout/LayerOrder";

describe("LAYER_ORDER", () => {
  it("gives every layer a distinct place, back to front in the order the prompt sets", () => {
    expect(
      Object.entries(LAYER_ORDER)
        .sort(([, a], [, b]) => a - b)
        .map(([layer]) => layer),
    ).toEqual([
      "background",
      "interaction",
      "sceneWeather",
      "overlay",
      "qr",
      "preview",
      "handMarkers",
      "covers",
      "debug",
      "loading",
      "hud",
    ]);
    expect(new Set(Object.values(LAYER_ORDER)).size).toBe(Object.keys(LAYER_ORDER).length);
  });

  it("names each layer's CSS custom property in kebab case", () => {
    expect(LAYER_ORDER_PROPERTIES["--layer-scene-weather"]).toBe(String(LAYER_ORDER.sceneWeather));
    expect(LAYER_ORDER_PROPERTIES["--layer-hand-markers"]).toBe(String(LAYER_ORDER.handMarkers));
    expect(LAYER_ORDER_PROPERTIES["--layer-qr"]).toBe(String(LAYER_ORDER.qr));
  });
});
