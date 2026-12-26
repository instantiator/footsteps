import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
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
