import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadCameraChoice, saveCameraChoice } from "../src/components/camera/CameraChoice";
import HudCameraPanel from "../src/components/core/HudCameraPanel";
import { DEFAULT_APP_CONFIG } from "../src/config/AppConfig";
import type { GameData } from "../src/entities/data/GameData";
import { AppConfigContext } from "../src/providers/AppConfigContext";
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

/** A game whose camera players can do without, playing by mouse instead. */
const optionalCameraGame: GameData = {
  ...simpleGameData,
  modules: { ...simpleGameData.modules, avatar: { mode: "camera", fallback: "mouse" } },
};

const renderPanel = ({ gameData = simpleGameData, noCamera = false } = {}) =>
  render(
    <MemoryRouter initialEntries={["/game/hud-game/play"]}>
      <AppConfigContext.Provider value={{ ...DEFAULT_APP_CONFIG, noCamera }}>
        <GameDataContext.Provider
          value={{
            gameData,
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
      </AppConfigContext.Provider>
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
    window.history.replaceState(null, "", "/");
  });

  it("offers No camera only in a game that can do without one", async () => {
    renderPanel();
    await screen.findByRole("option", { name: "Laptop camera" });
    expect(screen.queryByRole("option", { name: "No camera" })).toBeNull();
    renderPanel({ gameData: optionalCameraGame });
    expect(await screen.findByRole("option", { name: "No camera" })).toBeInTheDocument();
  });

  it("switches to playing without the camera, keeping the camera chosen, and reloads", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    saveCameraChoice({ deviceId: "rear", mirror: true });
    renderPanel({ gameData: optionalCameraGame });
    await choose("No camera");
    expect(screen.getByRole("button", { name: "Recalibrate" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    expect(new URLSearchParams(window.location.search).get("noCamera")).toBe("true");
    expect(loadCameraChoice().deviceId).toBe("rear");
  });

  it("shows No camera while playing without one, and switches back to a camera", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    window.history.replaceState(null, "", "/?noCamera=true&debug=true");
    renderPanel({ gameData: optionalCameraGame, noCamera: true });
    await screen.findByRole("option", { name: "Laptop camera" });
    expect(screen.getByRole("combobox", { name: "Selected camera" })).toHaveValue("none");
    await choose("Laptop camera");
    fireEvent.click(screen.getByRole("button", { name: "Select" }));
    expect(window.location.search).toBe("?debug=true");
    expect(loadCameraChoice().deviceId).toBe("laptop");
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
    expect(window.location.search).toBe("");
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
