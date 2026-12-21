import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadCameraChoice, saveCameraChoice } from "../src/components/camera/CameraChoice";
import HudCameraPanel from "../src/components/core/HudCameraPanel";
import { GameDataContext } from "../src/providers/GameDataContext";
import { simpleGameData } from "./data/SampleGameState";
import { FakeMediaStream, FakeMediaStreamTrack } from "./helpers/media";
import { stubGetUserMedia } from "./helpers/permissions";

/** A camera the browser lists. */
const device = (deviceId: string, label: string): MediaDeviceInfo => ({
  deviceId,
  label,
  kind: "videoinput",
  groupId: "group",
  toJSON: () => ({}),
});

/** Prints the current route and query. */
const RoutePath = () => {
  const { pathname, search } = useLocation();
  return <p data-testid="route">{pathname + search}</p>;
};

const renderPanel = () =>
  render(
    <MemoryRouter initialEntries={["/game/hud-game/play"]}>
      <GameDataContext.Provider
        value={{
          gameData: simpleGameData,
          gameId: "hud-game",
          gameBase: undefined,
          resources: {},
          expressions: new Map(),
        }}
      >
        <HudCameraPanel />
        <Routes>
          <Route path="*" element={<RoutePath />} />
        </Routes>
      </GameDataContext.Provider>
    </MemoryRouter>,
  );

/** Picks a camera from the list. */
const choose = async (label: string) => {
  const option = await screen.findByRole<HTMLOptionElement>("option", { name: label });
  fireEvent.change(screen.getByRole("combobox", { name: "Selected camera" }), { target: { value: option.value } });
};

describe("HudCameraPanel", () => {
  let camera: ReturnType<typeof stubGetUserMedia>;
  beforeEach(() => {
    localStorage.clear();
    camera = stubGetUserMedia();
    camera.enumerateDevices.mockResolvedValue([device("laptop", "Laptop camera"), device("rear", "Rear camera")]);
  });
  afterEach(() => {
    camera.restore();
    vi.restoreAllMocks();
  });

  it("lists the cameras, showing the one chosen", async () => {
    saveCameraChoice({ deviceId: "rear", mirror: true });
    renderPanel();
    await screen.findByRole("option", { name: "Laptop camera" });
    expect(screen.getByRole("combobox", { name: "Selected camera" })).toHaveValue("rear");
  });

  it("marks the camera the game is streaming from as active", async () => {
    const video = document.createElement("video");
    video.srcObject = new FakeMediaStream([new FakeMediaStreamTrack({ deviceId: "rear" })]);
    document.body.append(video);
    try {
      renderPanel();
      expect(await screen.findByRole("option", { name: "Rear camera (active)" })).toBeInTheDocument();
      expect(screen.getByRole("option", { name: "Laptop camera" })).toBeInTheDocument();
    } finally {
      video.remove();
    }
  });

  it("marks none active while the game has no camera stream", async () => {
    renderPanel();
    await screen.findByRole("option", { name: "Laptop camera" });
    expect(screen.queryByRole("option", { name: /\(active\)/ })).toBeNull();
  });

  it("saves the camera selected, keeping the mirror but not the old camera's size, after asking", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    saveCameraChoice({ deviceId: "rear", mirror: true, size: { width: 640, height: 480 } });
    renderPanel();
    await choose("Laptop camera");
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    expect(loadCameraChoice()).toEqual({ deviceId: "laptop", mirror: true, size: undefined });
  });

  it("changes nothing when the switch is cancelled", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(false);
    renderPanel();
    await choose("Rear camera");
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    expect(loadCameraChoice().deviceId).toBeUndefined();
  });

  it("leaves for the calibration page, asking it to come back to the game", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPanel();
    await choose("Rear camera");
    fireEvent.click(screen.getByRole("button", { name: "Recalibrate" }));
    expect(loadCameraChoice().deviceId).toBe("rear");
    expect(screen.getByTestId("route")).toHaveTextContent("/game/hud-game/calibrate?back=play");
  });
});

describe("HudCameraPanel in a browser that can't list cameras", () => {
  it("offers only the default camera, and says nothing about it", async () => {
    const warn = vi.spyOn(console, "warn");
    renderPanel();
    await act(() => Promise.resolve()); // the listing settles
    const select = screen.getByRole<HTMLSelectElement>("combobox", { name: "Selected camera" });
    expect([...select.options].map(({ label }) => label)).toEqual(["Default camera"]);
    expect(warn).not.toHaveBeenCalled();
  });
});
