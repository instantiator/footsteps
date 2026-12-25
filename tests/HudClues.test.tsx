import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import HudClues from "../src/components/core/HudClues";
import { showClue, shownClue } from "../src/components/core/logic/Clues";
import { startSceneRuns } from "../src/components/core/logic/GameStateUtils";
import { createBlankGameState, type GameState } from "../src/entities/state/GameState";
import { GameStateContext } from "../src/providers/GameStateContext";
import { challenge, game, stage } from "./data/GameBuilders";

const SCOPE = "challenge:s1:c1:challenge-in-progress";

/** A game in stage s1, whose c1 scene is shown. */
const playing = (): GameState => {
  const state = createBlankGameState(game(["game-overview-stages"], [stage("s1", [challenge("c1")])]));
  return { ...state, current: { ...state.current, stageId: "s1" } };
};

/** Two clues shown, Puppycorn twice, Reindeericorn last. */
const twoShown = (): GameState =>
  [
    { name: "Puppycorn", text: "Up the stairs" },
    { name: "Reindeericorn", text: "By a cold place" },
    { name: "Puppycorn", text: "Up the stairs" },
    { name: "Reindeericorn", text: "By a cold place" },
  ].reduce((state, clue) => showClue(state, SCOPE, clue), playing());

/** The HUD's clue controls over state it can change, printing the clue showing; "End scene" ends the scene's run. */
const Harness = ({ initial }: { initial: GameState }) => {
  const [gameState, setGameState] = useState(initial);
  return (
    <GameStateContext.Provider value={{ gameState, setGameState }}>
      <HudClues />
      <output data-testid="showing">{shownClue(gameState)?.name ?? "none"}</output>
      <button onClick={() => setGameState((state) => startSceneRuns(state, [SCOPE]))}>End scene</button>
    </GameStateContext.Provider>
  );
};

const options = () =>
  [...screen.getByRole("combobox", { name: "Clue scrolls" }).querySelectorAll("option")]
    .filter((option) => !option.disabled)
    .map((option) => option.textContent);

describe("HudClues", () => {
  it("lists each clue the scene has shown once", () => {
    render(<Harness initial={twoShown()} />);
    expect(options()).toEqual(["Puppycorn", "Reindeericorn"]);
  });

  it("shows the chosen clue again, once one is chosen", () => {
    render(<Harness initial={twoShown()} />);
    const show = screen.getByRole("button", { name: "Show clue" });
    expect(show).toBeDisabled();
    fireEvent.change(screen.getByRole("combobox", { name: "Clue scrolls" }), { target: { value: "Puppycorn" } });
    fireEvent.click(show);
    expect(screen.getByTestId("showing")).toHaveTextContent("Puppycorn");
  });

  it("dismisses the clue showing, and can't with none showing", () => {
    render(<Harness initial={twoShown()} />);
    const dismiss = screen.getByRole("button", { name: "Dismiss clue" });
    fireEvent.click(dismiss);
    expect(screen.getByTestId("showing")).toHaveTextContent("none");
    expect(dismiss).toBeDisabled();
  });

  it("empties the list as the scene ends", () => {
    render(<Harness initial={twoShown()} />);
    fireEvent.click(screen.getByRole("button", { name: "End scene" }));
    expect(options()).toEqual([]);
    expect(screen.getByRole("button", { name: "Show clue" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Dismiss clue" })).toBeDisabled();
  });
});
