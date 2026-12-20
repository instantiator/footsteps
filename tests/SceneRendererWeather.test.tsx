import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import SceneRenderer from "../src/pages/SceneRenderer";
import { stubMediaPlayback } from "./helpers/media";

const json = () => screen.getByLabelText("Weather JSON").textContent;

/** Renders the scene renderer with its Weather tab open. */
const renderWeatherTab = () => {
  const rendered = render(
    <MemoryRouter>
      <SceneRenderer />
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole("tab", { name: "Weather" }));
  return rendered;
};

/** Waits until the scene's template has rendered into the preview. */
const sceneRendered = (container: HTMLElement) =>
  waitFor(() => expect(container.querySelector("[data-rendered]")).not.toBeNull());

afterEach(() => {
  cleanup(); // while playback is still stubbed, as the camera's video is released on its way out
  vi.restoreAllMocks();
});

describe("the scene renderer's weather picker", () => {
  it("shows no weather until a kind is ticked, then mounts the weather layer for it", async () => {
    const { container } = renderWeatherTab();
    expect(json()).toBe("[]");
    expect(container.querySelectorAll("canvas.weatherLayer")).toHaveLength(0);
    fireEvent.click(screen.getByRole("checkbox", { name: "rain" }));
    await waitFor(() => expect(container.querySelectorAll("canvas.weatherLayer").length).toBeGreaterThan(0));
  });

  it("shows the picks as JSON for a scene's weather, leaving out default extents", async () => {
    const { container } = renderWeatherTab();
    fireEvent.click(screen.getByRole("checkbox", { name: "rain" }));
    fireEvent.change(screen.getByLabelText("rain intensity"), { target: { value: "0.6" } });
    expect(json()).toBe('[{"type":"rain","intensity":0.6}]');

    fireEvent.change(screen.getAllByRole("combobox", { name: /left/ })[0], { target: { value: "left-wall" } });
    fireEvent.change(screen.getAllByRole("combobox", { name: /rear/ })[0], { target: { value: "number" } });
    fireEvent.change(screen.getByLabelText("rear extent"), { target: { value: "30" } });
    expect(json()).toBe('[{"type":"rain","intensity":0.6,"extent":{"left":"left-wall","rear":30}}]');
    await sceneRendered(container);
  });
});

describe("the scene renderer's camera", () => {
  it("offers the camera and a way to calibrate it once the camera is on, asking first when edits would be lost", async () => {
    stubMediaPlayback();
    const { container } = renderWeatherTab();
    expect(screen.queryByRole("link", { name: "Calibrate" })).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "Camera" }));
    expect(screen.getByRole("combobox", { name: "Camera" })).toBeTruthy();
    const calibrate = screen.getByRole("link", { name: "Calibrate" });
    expect(calibrate.getAttribute("href")).toBe("/scene-renderer/calibrate");

    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    fireEvent.click(calibrate);
    expect(confirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox", { name: "rain" }));
    fireEvent.click(calibrate);
    expect(confirm).toHaveBeenCalledTimes(1);
    await sceneRendered(container);
  });
});
