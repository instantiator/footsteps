import type { GameData } from "../../entities/data/GameData";
import type { GameStageData } from "../../entities/data/GameStageData";

/** A stage's puzzles and searches, in order: its own steps', then each challenge's, that have an overview entry. */
const activitiesOf = (stage: GameStageData) =>
  [
    ...(stage.gameGuideData?.steps ?? []),
    ...stage.challenges.flatMap((challenge) => challenge.gameGuideData?.steps ?? []),
  ].flatMap((step) => (step.overview ? [step.overview] : []));

/** One stage at a glance: its number, label and characters, its puzzles and searches with their rooms, and its keywords. */
function StageBlock({ stage, number }: { stage: GameStageData; number: number }) {
  const characters = stage.gameGuideData?.characters ?? [];
  const keywords = stage.challenges.flatMap((challenge) => challenge.solution.answers);
  return (
    <li className="guide-overview-block">
      <h3>
        <strong>
          {number}. {stage.label ?? stage.id}
        </strong>
        {characters.length > 0 && ` (${characters.join(", ")})`}
      </h3>
      <ul>
        {activitiesOf(stage).map((activity, index) => (
          <li key={index}>
            <strong>{activity.name}</strong> ({activity.rooms.join(", ")})
          </li>
        ))}
      </ul>
      {keywords.length > 0 && (
        <p className="guide-overview-keyword">{keywords.map((keyword) => keyword.toUpperCase()).join(" or ")}</p>
      )}
    </li>
  );
}

/** The game guide's overview, above the stages: a block per stage, for the host and operator to see the whole game. */
export default function GuideOverview({ gameData }: { gameData: GameData }) {
  return (
    <section className="guide-overview" aria-labelledby="guide-overview-heading">
      <h2 id="guide-overview-heading">Overview</h2>
      <ol className="guide-overview-blocks">
        {gameData.stages.map((stage, index) => (
          <StageBlock key={stage.id} stage={stage} number={index + 1} />
        ))}
      </ol>
    </section>
  );
}
