import { useState } from "react";
import { Link } from "react-router";
import type { GameSetupStep } from "../../entities/data/GameGuideData";
import { useGameData } from "../../providers/GameDataHook";
import { GuideImages, GuideText } from "./GuideText";
import ImageViewer from "./ImageViewer";
import "./GameGuide.css";
import { usePageTitle } from "../../util/PageTitle";

/** The setup steps in one place, each with its number down the page. */
interface LocationVisit {
  /** Where the steps are done. */
  location: string;
  /** The steps, numbered from 1 across the whole guide. */
  steps: { step: GameSetupStep; number: number }[];
}

/** The setup steps grouped by place, the places in the order they first appear, numbered down the page. */
const visitsOf = (steps: GameSetupStep[]): LocationVisit[] => {
  const places = new Map<string, GameSetupStep[]>();
  for (const step of steps) places.set(step.location, [...(places.get(step.location) ?? []), step]);
  let number = 0;
  return [...places].map(([location, placeSteps]) => ({
    location,
    steps: placeSteps.map((step) => ({ step, number: ++number })),
  }));
};

/**
 * The setup guide: what to set up before the game, room by room, each room's steps in the order they must be done, so
 * each box is locked with the right thing inside before what depends on it.
 */
export default function SetupGuide() {
  const { gameId, gameData, resources } = useGameData();
  usePageTitle(`Setup: ${gameData.title}`);
  const [viewing, setViewing] = useState<string>();
  const steps = gameData.setupGuide ?? [];

  return (
    <div className="game-guide" style={{ fontFamily: gameData.gameContainerStyle.fontFamily }}>
      <header className="guide-header">
        <h1>{gameData.title}: setup</h1>
      </header>
      <main className="guide-main">
        {steps.length === 0 && (
          <>
            <p>This game has no setup guide.</p>
            <Link to={`/game/${gameId}`}>Back to the game</Link>
          </>
        )}
        {visitsOf(steps).map((visit) => (
          <section key={visit.steps[0].number} className="guide-section guide-stage">
            <h2 className="guide-heading">
              <span>{visit.location}</span>
            </h2>
            <ol className="guide-steps guide-body">
              {visit.steps.map(({ step, number }) => (
                <li key={number} className="guide-step guide-step-player-activity">
                  <span className="guide-step-number" aria-hidden="true">
                    {number}
                  </span>
                  <h3 className="guide-setup-title">
                    {step.container && <strong>{step.container}: </strong>}
                    {step.title}
                  </h3>
                  <div className="guide-step-content">
                    {step.description && <GuideText text={step.description} />}
                    {step.images && <GuideImages names={step.images} resources={resources} onView={setViewing} />}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </main>
      <ImageViewer src={viewing} onClose={() => setViewing(undefined)} />
    </div>
  );
}
