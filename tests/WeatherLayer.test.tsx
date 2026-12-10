import { render, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DEFAULT_CORNERS, cropPlacement, floorCrop } from "../src/components/camera/FloorGeometry";
import { depthZIndex, UNSORTED_PLAYER_Z_INDEX } from "../src/components/camera/PlayerPosition";
import { readSafeMotion } from "../src/components/core/Photosensitivity";
import WeatherLayer from "../src/components/core/weather/WeatherLayer";
import WeatherOverlay from "../src/components/core/weather/WeatherOverlay";
import { easeLevels, noLevels, type ShownWeather } from "../src/components/core/weather/WeatherLayers";
import { darkness } from "../src/components/core/weather/WeatherProfiles";

const floor = { corners: DEFAULT_CORNERS, crop: cropPlacement(floorCrop(DEFAULT_CORNERS), false), mirrored: false };
const rain: ShownWeather = new Map([["rain", { intensity: 0.5, fadeMs: 1000 }]]);

/** The z-indexes of the weather canvases drawn, back to front. */
const zIndexesOf = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLCanvasElement>("canvas.weatherLayer")].map(({ style }) => Number(style.zIndex));

describe("the weather layer", () => {
  it("draws nothing without weather, or with weather only fading away", () => {
    const { container } = render(<WeatherLayer weather={new Map()} floor={floor} />);
    expect(zIndexesOf(container)).toEqual([]);
    const stopped: ShownWeather = new Map([["rain", { intensity: 0, fadeMs: 500 }]]);
    expect(zIndexesOf(render(<WeatherLayer weather={stopped} floor={floor} />).container)).toEqual([]);
  });

  it("puts a canvas in each depth band in 2.5D, among the players", () => {
    const { container } = render(<WeatherLayer weather={rain} floor={floor} />);
    expect(zIndexesOf(container)).toEqual([
      depthZIndex(0) - 2,
      depthZIndex(20),
      depthZIndex(40),
      depthZIndex(60),
      depthZIndex(80),
      depthZIndex(100),
      depthZIndex(100) + 3,
    ]);
  });

  it("puts one canvas behind the players and one in front in 2D", () => {
    const { container } = render(<WeatherLayer weather={rain} floor={undefined} />);
    expect(zIndexesOf(container)).toEqual([UNSORTED_PLAYER_Z_INDEX - 1, depthZIndex(100) + 3]);
  });

  it("eases each weather towards its intensity over its fade, and back to off", () => {
    const levels = noLevels();
    easeLevels(levels, rain, 500);
    expect(levels.rain).toBeCloseTo(0.5);
    easeLevels(levels, new Map([["rain", { intensity: 1, fadeMs: 1000 }]]), 250);
    expect(levels.rain).toBeCloseTo(0.75);
    easeLevels(levels, new Map([["rain", { intensity: 0, fadeMs: 1500 }]]), 750);
    expect(levels.rain).toBeCloseTo(0.25);
    easeLevels(levels, new Map(), 500);
    expect(levels.rain).toBeCloseTo(0);
    expect(levels.snow).toBe(0);
  });
});

describe("the weather overlay", () => {
  const players = { current: new Map() };
  const overlay = (weather: ShownWeather) =>
    render(<WeatherOverlay weather={weather} floor={floor} players={players} pointerIsPlayer={false} />).container;

  it("shows nothing for weather it doesn't draw", () => {
    expect(overlay(rain).querySelector(".weatherOverlay")).toBeNull();
  });

  it("darkens the scene to the dark's intensity, lightened in safe mode", async () => {
    const container = overlay(new Map([["dark", { intensity: 0.7, fadeMs: 1 }]]));
    const dark = container.querySelector<HTMLDivElement>(".weatherDark");
    expect(container.querySelector("canvas.weatherOverlay")).not.toBeNull();
    await waitFor(() => expect(Number(dark?.style.opacity)).toBeCloseTo(darkness(0.7, readSafeMotion())));
  });
});
