import { useState } from "react";
import { useGameState } from "../../providers/GameStateHook";
import { dismissClue, sceneClues, showClue, shownClue } from "./logic/Clues";
import { hudControlStyle, hudSelectStyle } from "./HudStyles";

/** Controls side by side, sharing the panel's width. */
const rowStyle = { display: "flex", gap: 6 } as const;

/**
 * The clue scrolls the scene shown has shown, to show one again, and Dismiss clue for the one showing. The list empties
 * as the scene ends.
 */
export default function HudClues() {
  const { gameState, setGameState } = useGameState();
  const clues = sceneClues(gameState);
  const [picked, setPicked] = useState("");
  const chosen = clues?.shown.find(({ name }) => name === picked);
  return (
    <>
      <select
        aria-label="Clue scrolls"
        style={hudSelectStyle}
        value={chosen?.name ?? ""}
        onChange={(event) => setPicked(event.target.value)}
      >
        <option value="" disabled>
          Clue scrolls…
        </option>
        {clues?.shown.map(({ name }) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <div style={rowStyle}>
        <button
          style={{ ...hudControlStyle, flex: 1 }}
          disabled={chosen === undefined}
          onClick={() => clues && chosen && setGameState((state) => showClue(state, clues.scope, chosen))}
        >
          Show clue
        </button>
        <button
          style={{ ...hudControlStyle, flex: 1 }}
          disabled={shownClue(gameState) === undefined}
          onClick={() => setGameState(dismissClue)}
        >
          Dismiss clue
        </button>
      </div>
    </>
  );
}
