import { useGameState } from "../../providers/GameStateHook";
import { operatorNotes } from "./logic/HudNavigation";

/** The notes, boxed, keeping their line breaks. */
const notesStyle = {
  margin: 0,
  border: "1px solid #0003",
  borderRadius: 4,
  padding: 6,
  whiteSpace: "pre-wrap",
  fontSize: "0.85em",
} as const;

/** The stage and challenge shown, and the challenge's notes for the operator if it has any; that no stage is open, if none is. */
export default function HudNotes() {
  const { gameState } = useGameState();
  const notes = operatorNotes(gameState);
  if (notes === undefined) return <p style={{ margin: 0 }}>No stage open</p>;
  return (
    <>
      <p style={{ margin: 0 }}>{notes.stage}</p>
      {notes.challenge !== undefined && (
        <>
          <p style={{ margin: 0 }}>{notes.challenge}</p>
          {notes.notes !== undefined && (
            <p style={notesStyle} aria-label="Notes">
              {notes.notes}
            </p>
          )}
        </>
      )}
    </>
  );
}
