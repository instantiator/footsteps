import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { showClue } from "../src/components/core/logic/Clues";
import ClueScroll, { ShownClue } from "../src/components/core/sfx/ClueScroll";
import { createBlankGameState, type GameState } from "../src/entities/state/GameState";
import { GameStateContext } from "../src/providers/GameStateContext";
import { challenge, game, stage } from "./data/GameBuilders";

const SCOPE = "challenge:s1:c1:challenge-in-progress";

/** A game in stage s1, whose c1 scene is shown. */
const playing = (): GameState => {
  const state = createBlankGameState(game(["game-overview-stages"], [stage("s1", [challenge("c1")])]));
  return { ...state, current: { ...state.current, stageId: "s1" } };
};

/** The clue showing, in state that an "Again" button changes with `again`. */
const Harness = ({ initial, again }: { initial: GameState; again?: (state: GameState) => GameState }) => {
  const [gameState, setGameState] = useState(initial);
  return (
    <GameStateContext.Provider value={{ gameState, setGameState }}>
      <ShownClue />
      {again && <button onClick={() => setGameState(again)}>Again</button>}
    </GameStateContext.Provider>
  );
};

afterEach(() => vi.useRealTimers());

describe("ClueScroll", () => {
  it("announces its whole text as a status", () => {
    render(<ClueScroll text={"Up the stairs\ntake a peek"} />);
    expect(screen.getByRole("status", { name: "Up the stairs\ntake a peek" })).toBeInTheDocument();
  });

  it("shows each character in its own span, each starting later than the one before", () => {
    const { container } = render(<ClueScroll text="Hi you" />);
    const spans = [...container.querySelectorAll(".clueScrollText > span")];
    expect(spans.map((span) => span.textContent)).toEqual(["H", "i", " ", "y", "o", "u"]);
    expect(spans.map((span) => (span as HTMLElement).style.getPropertyValue("--clue-delay"))).toEqual([
      "0ms",
      "30ms",
      "60ms",
      "90ms",
      "120ms",
      "150ms",
    ]);
  });

  it("starts its second line at a line break", () => {
    const { container } = render(<ClueScroll text={"One\nTwo"} />);
    expect(container.querySelector(".clueScrollText")?.innerHTML).toMatch(/O.*n.*e.*<br>.*T.*w.*o/);
  });
});

describe("ShownClue", () => {
  it("shows the clue showing, and nothing once it is dismissed by its timeout", () => {
    vi.useFakeTimers();
    render(<Harness initial={showClue(playing(), SCOPE, { name: "A", text: "Look up", timeoutMs: 1000 })} />);
    expect(screen.getByRole("status", { name: "Look up" })).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("keeps a clue shown again in the meantime for its own timeout", () => {
    vi.useFakeTimers();
    const clue = { name: "A", text: "Look up", timeoutMs: 1000 };
    render(<Harness initial={showClue(playing(), SCOPE, clue)} again={(state) => showClue(state, SCOPE, clue)} />);
    act(() => void vi.advanceTimersByTime(600));
    fireEvent.click(screen.getByRole("button", { name: "Again" }));
    act(() => void vi.advanceTimersByTime(600));
    expect(screen.getByRole("status")).toBeInTheDocument();
    act(() => void vi.advanceTimersByTime(400));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("stays without a timeout", () => {
    vi.useFakeTimers();
    render(<Harness initial={showClue(playing(), SCOPE, { name: "A", text: "Look up" })} />);
    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.getByRole("status")).toBeInTheDocument();
  });
});
