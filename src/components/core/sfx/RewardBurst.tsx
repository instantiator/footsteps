import { useReward } from "partycles";
import { useEffect, useRef } from "react";
import type { GameRewardData } from "../../../entities/data/GameData";

/** Props for {@link RewardBurst}. */
interface RewardBurstProps {
  /** Identifies this burst among others playing at the same time. */
  id: number | string;
  /** The celebration to show. */
  reward: GameRewardData;
  /** Where on screen it starts; the middle of the game if not given. */
  at?: { x: number; y: number };
  /** Called once the animation has finished, so the burst can be removed. */
  onDone: () => void;
}

/**
 * One celebration a rule asked for: shows its partycles animation once, when mounted.
 * One per reward, as partycles fixes a hook's animation when the hook is created.
 */
export default function RewardBurst({ id, reward: { animation, particleCount }, at, onDone }: RewardBurstProps) {
  const elementId = `reward-burst-${id}`;
  const { reward } = useReward(elementId, animation, { particleCount: particleCount ?? 200 });
  // The latest of each, as both change on every render, and the burst starts only once
  const latest = useRef({ reward, onDone });
  useEffect(() => {
    latest.current = { reward, onDone };
  });

  useEffect(() => {
    // A frame later: partycles renders into a React root of its own, which it can't start within this commit
    const frame = requestAnimationFrame(() => void latest.current.reward().then(() => latest.current.onDone()));
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <div
      id={elementId}
      style={{
        ...(at === undefined
          ? { position: "absolute", top: "50vh", left: "50vw" }
          : { position: "fixed", top: at.y, left: at.x }),
        width: 0,
        height: 0,
        pointerEvents: "none",
      }}
    />
  );
}
