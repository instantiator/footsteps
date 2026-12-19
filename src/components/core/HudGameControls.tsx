import { useState } from "react";
import { REWARD_ANIMATIONS } from "../../entities/data/GameData";
import type { GameFeedbackAction } from "../../entities/data/scenes/GameSceneData";
import { useGameState } from "../../providers/GameStateHook";
import { hudControlStyle, hudSelectStyle } from "./HudStyles";
import { completeShown, queueHudEffect, soundResources, unsolvedShown } from "./logic/HudNavigation";

/** Completes every unsolved challenge on screen, as if answered; only there when one is. */
export function CompleteChallengeButton() {
  const { gameState, setGameState } = useGameState();
  if (unsolvedShown(gameState).length === 0) return null;
  return (
    <button style={hudControlStyle} onClick={() => setGameState(completeShown)}>
      Complete challenge
    </button>
  );
}

/** Props for {@link PlayChoice}. */
interface PlayChoiceProps<T extends string> {
  /** Names the dropdown. */
  label: string;
  /** Shown while nothing is chosen. */
  placeholder: string;
  /** The button's name for screen readers and its tooltip, eg. "Play sound". */
  action: string;
  /** The button's short text, eg. "Play". */
  short: string;
  choices: readonly T[];
  /** Plays the chosen one. */
  play: (choice: T) => void;
}

/** A dropdown of choices, and a button that plays the chosen one. */
function PlayChoice<T extends string>({ label, placeholder, action, short, choices, play }: PlayChoiceProps<T>) {
  const [chosen, setChosen] = useState<T>();
  return (
    <div style={{ display: "flex", gap: 6 }}>
      <select
        aria-label={label}
        style={{ ...hudSelectStyle, flex: 1, minWidth: 0 }}
        value={chosen ?? ""}
        disabled={choices.length === 0}
        onChange={(event) => setChosen(choices.find((choice) => choice === event.target.value))}
      >
        <option value="">{placeholder}</option>
        {choices.map((choice) => (
          <option key={choice} value={choice}>
            {choice}
          </option>
        ))}
      </select>
      <button
        style={{ ...hudControlStyle, minWidth: "5.5em" }}
        aria-label={action}
        title={action}
        disabled={chosen === undefined}
        onClick={() => chosen && play(chosen)}
      >
        {short}
      </button>
    </div>
  );
}

/** A reward to burst on each player, and a sound to play, as a rule would. */
export function FeedbackControls() {
  const { gameState, setGameState } = useGameState();
  const queue = (effect: GameFeedbackAction) => setGameState((state) => queueHudEffect(state, effect));
  return (
    <>
      <PlayChoice
        label="Reward"
        placeholder="Reward..."
        action="Reward players"
        short="Players"
        choices={REWARD_ANIMATIONS}
        play={(animation) => queue({ reward: { animation }, players: "all" })}
      />
      <PlayChoice
        label="Sound"
        placeholder="Sound..."
        action="Play sound"
        short="Play"
        choices={soundResources(gameState.gameData.resources)}
        play={(sound) => queue({ sound })}
      />
    </>
  );
}
