import { useState } from "react";
import { Link } from "react-router";
import type { GameSetupStep } from "../../entities/data/GameGuideData";
import { useGameData } from "../../providers/GameDataHook";
import { Icon } from "./GuideIcon";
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

/** A step's key in the saved checks: its place and title, which outlast a reordering of the list. */
const stepKey = (step: GameSetupStep) => `${step.location}/${step.title}`;

/** What's saved, unchecked; nothing while prerendering, where there's no storage. */
const savedChecks = (storageKey: string): unknown =>
  typeof window === "undefined" ? [] : JSON.parse(localStorage.getItem(storageKey) ?? "[]");

/** The checked steps, saved per game so they survive a reload, and how to toggle one or clear them all. */
const useChecks = (gameId: string) => {
  const storageKey = `setup-guide-${gameId}`;
  const [checked, setChecked] = useState<Set<string>>(() => {
    try {
      const saved = savedChecks(storageKey);
      return new Set(Array.isArray(saved) ? saved.filter((key) => typeof key === "string") : []);
    } catch {
      return new Set();
    }
  });

  const save = (next: Set<string>) => {
    setChecked(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify([...next]));
    } catch (error) {
      console.warn("Could not save the setup checks; they will be lost on reload:", error);
    }
  };

  const toggle = (key: string) => {
    const next = new Set(checked);
    if (!next.delete(key)) next.add(key);
    save(next);
  };

  return { isChecked: (key: string) => checked.has(key), toggle, clear: () => save(new Set()), any: checked.size > 0 };
};

/** The ✔ after a done title, and the class that turns it green. */
const done = (isDone: boolean) => ({ tick: isDone ? " ✔" : "", className: isDone ? " guide-setup-done" : "" });

/** One setup step: its number, and a title that checks it off when tapped. */
function SetupStep({
  step,
  number,
  checked,
  onToggle,
  onView,
}: {
  step: GameSetupStep;
  number: number;
  checked: boolean;
  onToggle: () => void;
  onView: (src: string) => void;
}) {
  const { resources } = useGameData();
  const { tick, className } = done(checked);
  return (
    <li className={`guide-step guide-setup-step${className}`}>
      <span className="guide-step-number" aria-hidden="true">
        {number}
      </span>
      <h3 className="guide-setup-title">
        <label>
          <input type="checkbox" className="guide-setup-check" checked={checked} onChange={onToggle} />
          {step.container && <strong>{step.container}: </strong>}
          {step.title}
          {tick}
        </label>
      </h3>
      <div className="guide-step-content">
        {step.description && <GuideText text={step.description} />}
        {step.images && <GuideImages names={step.images} resources={resources} onView={onView} />}
      </div>
    </li>
  );
}

/** The fixed header: the game's title, and Clear, which needs something checked. */
function SetupHeader({ title, canClear, onClear }: { title: string; canClear: boolean; onClear: () => void }) {
  return (
    <header className="guide-header">
      <h1>{title}: setup</h1>
      <div className="guide-header-controls">
        <button
          type="button"
          className="guide-icon-button"
          aria-label="Clear all checks"
          title="Clear all checks"
          disabled={!canClear}
          onClick={onClear}
        >
          <Icon name="reset" />
        </button>
      </div>
    </header>
  );
}

/**
 * The setup guide: what to set up before the game, room by room, each room's steps in the order they must be done, so
 * each box is locked with the right thing inside before what depends on it. Each step checks off, and a room is done
 * when all its steps are.
 */
export default function SetupGuide() {
  const { gameId, gameData } = useGameData();
  usePageTitle(`Setup: ${gameData.title}`);
  const [viewing, setViewing] = useState<string>();
  const checks = useChecks(gameId);
  const steps = gameData.setupGuide ?? [];

  const clear = () => {
    if (window.confirm("Clear all checked entries?")) checks.clear();
  };

  return (
    <div className="game-guide" style={{ fontFamily: gameData.gameContainerStyle.fontFamily }}>
      <SetupHeader title={gameData.title} canClear={checks.any} onClear={clear} />
      <main className="guide-main">
        {steps.length === 0 && (
          <>
            <p>This game has no setup guide.</p>
            <Link to={`/game/${gameId}`}>Back to the game</Link>
          </>
        )}
        {visitsOf(steps).map((visit) => {
          const room = done(visit.steps.every(({ step }) => checks.isChecked(stepKey(step))));
          return (
            <section key={visit.location} className={`guide-section guide-stage${room.className}`}>
              <h2 className="guide-heading">
                <span>
                  {visit.location}
                  {room.tick}
                </span>
              </h2>
              <ol className="guide-steps guide-body">
                {visit.steps.map(({ step, number }) => (
                  <SetupStep
                    key={number}
                    step={step}
                    number={number}
                    checked={checks.isChecked(stepKey(step))}
                    onToggle={() => checks.toggle(stepKey(step))}
                    onView={setViewing}
                  />
                ))}
              </ol>
            </section>
          );
        })}
      </main>
      <ImageViewer src={viewing} onClose={() => setViewing(undefined)} />
    </div>
  );
}
