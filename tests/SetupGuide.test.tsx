import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import SetupGuide from "../src/components/guide/SetupGuide";
import type { GameData } from "../src/entities/data/GameData";
import { GameDataProvider } from "../src/providers/GameDataProvider";
import GameRepositoryProvider from "../src/providers/GameRepositoryProvider";
import { game } from "./data/GameBuilders";

const renderSetup = (data: GameData) =>
  render(
    <MemoryRouter>
      <GameRepositoryProvider source={{ type: "RawRepository", repository: { games: { g: data } } }}>
        <GameDataProvider id="g">
          <SetupGuide />
        </GameDataProvider>
      </GameRepositoryProvider>
    </MemoryRouter>,
  );

/** Two steps in the kitchen and one in the hall. */
const twoRooms = (): GameData => ({
  ...game(["game-overview-stages"], []),
  setupGuide: [
    { location: "Kitchen", container: "Maze packet", title: "contains the mazes" },
    { location: "Kitchen", title: "Hide the pens" },
    { location: "Hall", title: "Hang the key box" },
  ],
});

const entry = (name: RegExp) => screen.findByRole("checkbox", { name });
const room = (name: string) => screen.getByRole("heading", { level: 2, name: new RegExp(`^${name}`) });

describe("setup guide checks", () => {
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("checks and unchecks an entry by its title, ticking it, and saves the checks", async () => {
    renderSetup(twoRooms());
    const pens = await entry(/Hide the pens/);
    expect(pens).toHaveAttribute("aria-checked", "false");

    fireEvent.click(pens);
    expect(pens).toHaveAttribute("aria-checked", "true");
    expect(pens).toHaveTextContent("Hide the pens ✔");
    expect(JSON.parse(localStorage.getItem("setup-guide-g")!)).toEqual(["Kitchen/Hide the pens"]);

    fireEvent.click(pens);
    expect(pens).toHaveTextContent(/^Hide the pens$/);
  });

  it("ticks a room once all its entries are checked, and unticks it when one is unchecked", async () => {
    renderSetup(twoRooms());
    fireEvent.click(await entry(/contains the mazes/));
    expect(room("Kitchen")).toHaveTextContent(/^Kitchen$/);

    fireEvent.click(await entry(/Hide the pens/));
    expect(room("Kitchen")).toHaveTextContent("Kitchen ✔");
    expect(room("Hall")).toHaveTextContent(/^Hall$/);

    fireEvent.click(await entry(/contains the mazes/));
    expect(room("Kitchen")).toHaveTextContent(/^Kitchen$/);
  });

  it("restores the saved checks, ignoring any that no longer match an entry", async () => {
    localStorage.setItem("setup-guide-g", JSON.stringify(["Hall/Hang the key box", "Hall/Gone", 3]));
    renderSetup(twoRooms());
    expect(await entry(/Hang the key box/)).toHaveAttribute("aria-checked", "true");
    expect(room("Hall")).toHaveTextContent("Hall ✔");
  });

  it("clears every check after confirming, and keeps them when cancelled", async () => {
    renderSetup(twoRooms());
    const clear = screen.getByRole("button", { name: "Clear all checks" });
    expect(clear).toBeDisabled();
    fireEvent.click(await entry(/Hide the pens/));

    vi.spyOn(window, "confirm").mockReturnValueOnce(false);
    fireEvent.click(clear);
    expect(await entry(/Hide the pens/)).toHaveAttribute("aria-checked", "true");

    vi.spyOn(window, "confirm").mockReturnValueOnce(true);
    fireEvent.click(clear);
    expect(await entry(/Hide the pens/)).toHaveAttribute("aria-checked", "false");
    expect(localStorage.getItem("setup-guide-g")).toBe("[]");
    expect(clear).toBeDisabled();
  });
});

describe("setup guide", () => {
  it("groups the steps by place, in the order each place first appears, numbered down the page", async () => {
    renderSetup({
      ...game(["game-overview-stages"], []),
      setupGuide: [
        { location: "TV room", title: "Lock the spell in the tree box" },
        { location: "TV room", title: "Leave the tree box on display", description: "- on the shelf\n- in view" },
        { location: "Shoe closet", container: "Key box", title: "contains the tree box key" },
        { location: "TV room", title: "Give the operator the cipher box" },
      ],
    });

    const places = await screen.findAllByRole("heading", { level: 2 });
    expect(places.map((place) => place.textContent)).toEqual(["TV room", "Shoe closet"]);
    const steps = screen.getAllByRole("heading", { level: 3 }).map((step) => step.closest("li")!);
    expect(steps.map((step) => step.textContent)).toEqual([
      "1Lock the spell in the tree box",
      "2Leave the tree box on displayon the shelfin view",
      "3Give the operator the cipher box",
      "4Key box: contains the tree box key",
    ]);
    expect(within(steps[3]).getByText("Key box:").tagName).toBe("STRONG");
    expect(within(steps[1]).getAllByRole("listitem")).toHaveLength(2);
  });

  it("titles the tab with the game's title", async () => {
    renderSetup({ ...game(["game-overview-stages"], []), setupGuide: [{ location: "Kitchen", title: "Hide it" }] });
    await screen.findByRole("heading", { level: 1 });
    expect(document.title).toBe("Setup: Test Game");
  });

  it("says when the game has no setup guide", async () => {
    renderSetup(game(["game-overview-stages"], []));
    expect(await screen.findByText("This game has no setup guide.")).toBeInTheDocument();
  });
});
