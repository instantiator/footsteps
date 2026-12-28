import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import HudNotes from "../src/components/core/HudNotes";
import { operatorNotes, progressOf } from "../src/components/core/logic/HudNavigation";
import { createBlankGameState, type GameState } from "../src/entities/state/GameState";
import { GameStateContext } from "../src/providers/GameStateContext";
import { challenge, game, stage } from "./data/GameBuilders";

/** A game with its stage s1 open, whose two challenges show together; c2 has notes. */
const playing = (open = true): GameState => {
  const kitty = { ...challenge("c2"), label: "Kittycorn", notes: "Get out:\n- the dominoes board" };
  const data = game(["game-overview-stages"], [{ ...stage("s1", [challenge("c1"), kitty]), label: "Waterfall" }]);
  const state = createBlankGameState(data);
  return open ? { ...state, current: { ...state.current, stageId: "s1" } } : state;
};

/** The state with the operator having gone to challenge c2. */
const focusedOnKitty = (state: GameState): GameState => ({
  ...state,
  session: { ...state.session, focusedChallenge: { stageId: "s1", challengeId: "c2" } },
});

const renderNotes = (gameState: GameState) =>
  render(
    <GameStateContext.Provider value={{ gameState, setGameState: () => {} }}>
      <HudNotes />
    </GameStateContext.Provider>,
  );

describe("operator notes", () => {
  it("show the stage, the challenge gone to, and its notes, line breaks kept", () => {
    renderNotes(focusedOnKitty(playing()));
    expect(screen.getByText("Stage 1: Waterfall")).toBeInTheDocument();
    expect(screen.getByText("Challenge 1.2: Kittycorn")).toBeInTheDocument();
    expect(screen.getByLabelText("Notes").textContent).toBe("Get out:\n- the dominoes board");
  });

  it("are for the first challenge shown when none was gone to, with no box when it has none", () => {
    renderNotes(playing());
    expect(screen.getByText("Challenge 1.1")).toBeInTheDocument();
    expect(screen.queryByLabelText("Notes")).not.toBeInTheDocument();
  });

  it("say no stage is open on the overview", () => {
    renderNotes(playing(false));
    expect(screen.getByText("No stage open")).toBeInTheDocument();
    expect(operatorNotes(playing(false))).toBeUndefined();
  });
});

describe("progress for the guide", () => {
  it("is the open stage and its challenge on show", () => {
    expect(progressOf(playing())).toEqual({ stageId: "s1", challengeId: "c1", solved: [] });
  });

  it("follows the challenge the operator went to", () => {
    expect(progressOf(focusedOnKitty(playing())).challengeId).toBe("c2");
  });

  it("has no stage or challenge on the overview, and lists what's solved", () => {
    const state = playing(false);
    const solved = {
      ...state,
      stages: state.stages.map((s) => ({
        ...s,
        challengeStates: s.challengeStates.map((c, i) => ({ ...c, succeeded: i === 0 })),
      })),
    };
    expect(progressOf(solved)).toEqual({ stageId: null, challengeId: null, solved: ["s1/c1"] });
  });
});
