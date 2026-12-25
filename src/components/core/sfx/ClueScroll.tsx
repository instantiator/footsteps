import { useEffect, type CSSProperties } from "react";
import { useGameState } from "../../../providers/GameStateHook";
import { isDefined } from "../../../util/ObjectUtils";
import { dismissClue, shownClue } from "../logic/Clues";
import cluePaperImage from "../../../assets/resources/clue-paper.webp";
import "./ClueScroll.css";

/** Milliseconds between one character starting to fade in and the next. */
const CHARACTER_STAGGER_MS = 30;

/** Props for {@link ClueScroll}. */
interface ClueScrollProps {
  /** The short version of what a character said; a `\n` starts its second line. */
  text: string;
}

/**
 * A strip of old paper showing a clue: it fades in, then its text appears character by character. Give it a new `key`
 * each time a clue is shown, so showing one again starts its animation again.
 */
export default function ClueScroll({ text }: ClueScrollProps) {
  return (
    <div className="clueScroll" role="status" aria-live="polite" aria-label={text}>
      <div className="clueScrollPaper" style={{ backgroundImage: `url(${cluePaperImage})` }}>
        <p className="clueScrollText" aria-hidden="true">
          {[...text].map((character, index) =>
            character === "\n" ? (
              <br key={index} />
            ) : (
              <span key={index} style={{ "--clue-delay": `${index * CHARACTER_STAGGER_MS}ms` } as CSSProperties}>
                {character}
              </span>
            ),
          )}
        </p>
      </div>
    </div>
  );
}

/** The clue scroll the scenes shown are showing, if any: it goes by itself after its `timeoutMs`, if it has one. */
export function ShownClue() {
  const { gameState, setGameState } = useGameState();
  const clue = shownClue(gameState);
  const serial = clue?.serial;
  const timeoutMs = clue?.timeoutMs;
  useEffect(() => {
    if (!isDefined(timeoutMs)) return;
    // Only this showing goes: one shown since has its own timeout
    const timer = setTimeout(
      () => setGameState((state) => (shownClue(state)?.serial === serial ? dismissClue(state) : state)),
      timeoutMs,
    );
    return () => clearTimeout(timer);
  }, [serial, timeoutMs, setGameState]);
  return isDefined(clue) ? <ClueScroll key={clue.serial} text={clue.text} /> : null;
}
