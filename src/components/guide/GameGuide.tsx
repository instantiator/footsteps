import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import type { GameChallengeData } from "../../entities/data/GameChallengeData";
import type { GameData } from "../../entities/data/GameData";
import type { GameGuideData, GameGuideStep, GameGuideStepType } from "../../entities/data/GameGuideData";
import type { GameStageData } from "../../entities/data/GameStageData";
import { useGameData } from "../../providers/GameDataHook";
import type { GameProgressData } from "../core/logic/HudNavigation";
import { followTarget, useGameProgress } from "./GameProgress";
import { GuideImages, GuideText } from "./GuideText";
import ImageViewer from "./ImageViewer";
import "./GameGuide.css";
import { usePageTitle } from "../../util/PageTitle";

/** A step as the guide shows it: an authored step, or one the guide adds (the notes, and the completion). */
type ShownStep = Omit<GameGuideStep, "type"> & { type: GameGuideStepType | "completion" };

/** What goes before each kind of step's title. A speech's title names its speaker. */
const STEP_PREFIX: Record<ShownStep["type"], string> = {
  "npc-speech": "",
  "player-activity": "Activity: ",
  "operator-activity": "Operator: ",
  "host-activity": "Host: ",
  completion: "Completion: ",
};

/** A challenge's steps: its own, then its operator notes, if any, then its completion from its keywords. */
const challengeSteps = (challenge: GameChallengeData): ShownStep[] => {
  const answers = challenge.solution.answers;
  return [
    ...(challenge.gameGuideData?.steps ?? []),
    ...(challenge.notes ? [{ type: "operator-activity" as const, title: "notes", description: challenge.notes }] : []),
    { type: "completion", title: answers.length > 0 ? answers.join(" or ") : "complete challenge" },
  ];
};

/** The ids of a stage's and a challenge's sections, which are also their open-state keys. */
const stageKey = (stageId: string) => `stage-${stageId}`;
const challengeKey = (stageId: string, challengeId: string) => `challenge-${stageId}-${challengeId}`;
const stepKeys = (prefix: string, steps: unknown[]) => steps.map((_, index) => `${prefix}-step-${index}`);

/** Every section's key: each stage's, its steps', each challenge's and their steps', for Expand all. */
const allKeys = (gameData: GameData): string[] =>
  gameData.stages.flatMap((stage) => [
    stageKey(stage.id),
    ...stepKeys(stageKey(stage.id), stage.gameGuideData?.steps ?? []),
    ...stage.challenges.flatMap((challenge) => {
      const key = challengeKey(stage.id, challenge.id);
      return [key, ...stepKeys(key, challengeSteps(challenge))];
    }),
  ]);

/** Which sections are open, and how to toggle one. */
interface Folds {
  /** Whether a section is open. */
  isOpen: (key: string) => boolean;
  /** Opens a closed section, or closes an open one. */
  toggle: (key: string) => void;
}

/** A guide section: a heading that folds and unfolds its body, if it has one. */
function Section({
  id,
  className,
  level,
  heading,
  folds,
  children,
}: {
  id: string;
  className: string;
  level: 2 | 3 | 4;
  heading: ReactNode;
  folds: Folds;
  children?: ReactNode;
}) {
  const Heading = `h${level}` as const;
  const open = folds.isOpen(id);
  return (
    <section id={id} className={`guide-section ${className}`}>
      <Heading className="guide-heading">
        {children ? (
          <button type="button" aria-expanded={open} onClick={() => folds.toggle(id)}>
            <span>{heading}</span>
            <span className="guide-chevron" aria-hidden="true">
              {open ? "▴" : "▾"}
            </span>
          </button>
        ) : (
          <span>{heading}</span>
        )}
      </Heading>
      {/* A folded body stays in the page, hidden, so that printing can show every section */}
      {children && (
        <div className="guide-body" hidden={!open}>
          {children}
        </div>
      )}
    </section>
  );
}

/** A stage's or a challenge's picture and description, side by side. */
function Summary({ guide, onView }: { guide: GameGuideData | undefined; onView: (src: string) => void }) {
  const { resources } = useGameData();
  if (!guide?.description && !guide?.image) return null;
  return (
    <div className="guide-summary">
      {guide.image && <GuideImages names={[guide.image]} resources={resources} onView={onView} />}
      {guide.description && <GuideText text={guide.description} />}
    </div>
  );
}

/** Numbered steps, joined by a line. */
function Steps({
  steps,
  keyPrefix,
  folds,
  onView,
}: {
  steps: ShownStep[];
  keyPrefix: string;
  folds: Folds;
  onView: (src: string) => void;
}) {
  const { resources } = useGameData();
  if (steps.length === 0) return null;
  return (
    <ol className="guide-steps">
      {steps.map((step, index) => {
        const hasBody = Boolean(step.description) || (step.images?.length ?? 0) > 0;
        return (
          <li key={index} className={`guide-step guide-step-${step.type}`}>
            <span className="guide-step-number" aria-hidden="true">
              {step.type === "completion" ? "✔" : index + 1}
            </span>
            <Section
              id={`${keyPrefix}-step-${index}`}
              className="guide-step-section"
              level={4}
              heading={`${STEP_PREFIX[step.type]}${step.title}`}
              folds={folds}
            >
              {hasBody && (
                <div className="guide-step-content">
                  {step.description && <GuideText text={step.description} />}
                  {step.images && <GuideImages names={step.images} resources={resources} onView={onView} />}
                </div>
              )}
            </Section>
          </li>
        );
      })}
    </ol>
  );
}

/** A stage: its own guide, then each of its challenges, numbered from the stage's number. */
function Stage({
  stage,
  number,
  solved,
  folds,
  onView,
}: {
  stage: GameStageData;
  number: number;
  solved: string[];
  folds: Folds;
  onView: (src: string) => void;
}) {
  const isSolved = (challenge: GameChallengeData) => solved.includes(`${stage.id}/${challenge.id}`);
  const tick = (done: boolean) => (done ? " ✔" : "");
  const key = stageKey(stage.id);
  return (
    <Section
      id={key}
      className="guide-stage"
      level={2}
      heading={`${number}. Stage: ${stage.label ?? stage.id}${tick(stage.challenges.every(isSolved))}`}
      folds={folds}
    >
      <Summary guide={stage.gameGuideData} onView={onView} />
      <Steps steps={stage.gameGuideData?.steps ?? []} keyPrefix={key} folds={folds} onView={onView} />
      {stage.challenges.map((challenge, index) => {
        const ckey = challengeKey(stage.id, challenge.id);
        return (
          <Section
            key={challenge.id}
            id={ckey}
            className="guide-challenge"
            level={3}
            heading={`${number}.${index + 1}. Challenge: ${challenge.label ?? challenge.id}${tick(isSolved(challenge))}`}
            folds={folds}
          >
            <Summary guide={challenge.gameGuideData} onView={onView} />
            <Steps steps={challengeSteps(challenge)} keyPrefix={ckey} folds={folds} onView={onView} />
          </Section>
        );
      })}
    </Section>
  );
}

/** The header's connection state: connected, or a spinner while the guide tries to reconnect. */
function Connection({ connected }: { connected: boolean }) {
  return connected ? (
    <span className="guide-connection">Connected</span>
  ) : (
    <output className="guide-connection guide-disconnected">
      <span className="guide-spinner" aria-hidden="true" /> Disconnected, reconnecting…
    </output>
  );
}

/**
 * Which sections are open, following the game's progress with Follow on: each update opens only the current stage and
 * challenge, and scrolls the challenge to the top. Sections still toggle by hand at any time.
 */
const useFollowingFolds = () => {
  const { gameId, gameData } = useGameData();
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [follow, setFollow] = useState(true);
  const [progress, setProgress] = useState<GameProgressData>();

  const goTo = (latest: GameProgressData) => {
    const target = followTarget(gameData, latest);
    if (target === undefined) return;
    const challenge = target.challengeId === undefined ? undefined : challengeKey(target.stageId, target.challengeId);
    const top = challenge ?? stageKey(target.stageId);
    setOpen(new Set([stageKey(target.stageId), top]));
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() =>
      document.getElementById(top)?.scrollIntoView({ block: "start", behavior: smooth ? "smooth" : "auto" }),
    );
  };

  const connected = useGameProgress(gameId, (latest) => {
    setProgress(latest);
    if (follow) goTo(latest);
  });

  const folds: Folds = {
    isOpen: (key) => open.has(key),
    toggle: (key) =>
      setOpen((keys) => {
        const next = new Set(keys);
        if (!next.delete(key)) next.add(key);
        return next;
      }),
  };

  const changeFollow = (on: boolean) => {
    setFollow(on);
    if (on && progress !== undefined) goTo(progress);
  };

  const expandAll = () => setOpen(new Set(allKeys(gameData)));
  const collapseAll = () => setOpen(new Set());

  return { folds, follow, changeFollow, expandAll, collapseAll, connected, solved: progress?.solved ?? [] };
};

/** A header icon: an outline drawing, sized to the text. */
const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 24 24" width="1.4em" height="1.4em" aria-hidden="true">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** The header's icons: chevrons apart to unfold, together to fold, and a crosshair, struck through when off. */
const ICONS = {
  expand: "M7 9l5-5 5 5M7 15l5 5 5-5",
  collapse: "M7 4l5 5 5-5M7 20l5-5 5 5",
  follow: "M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14M12 2v6M12 16v6M2 12h6M16 12h6",
  unfollow: "M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14M12 2v6M12 16v6M2 12h6M16 12h6M4 4l16 16",
};

/** The fixed header: the game's title, the connection, Expand all, Collapse all, and the Follow toggle, which needs the connection. */
function Header({
  title,
  connected,
  follow,
  onFollow,
  onExpandAll,
  onCollapseAll,
}: {
  title: string;
  connected: boolean;
  follow: boolean;
  onFollow: (on: boolean) => void;
  onExpandAll: () => void;
  onCollapseAll: () => void;
}) {
  const followLabel = follow ? "Following the game: tap to stop" : "Not following the game: tap to follow";
  return (
    <header className="guide-header">
      <h1>{title}</h1>
      <Connection connected={connected} />
      <div className="guide-header-controls">
        <button
          type="button"
          className="guide-icon-button"
          aria-label="Expand all"
          title="Expand all"
          onClick={onExpandAll}
        >
          <Icon d={ICONS.expand} />
        </button>
        <button
          type="button"
          className="guide-icon-button"
          aria-label="Collapse all"
          title="Collapse all"
          onClick={onCollapseAll}
        >
          <Icon d={ICONS.collapse} />
        </button>
        <button
          type="button"
          className="guide-icon-button"
          aria-label="Follow"
          aria-pressed={follow}
          title={connected ? followLabel : "Following needs the connection to the game"}
          disabled={!connected}
          onClick={() => onFollow(!follow)}
        >
          <Icon d={follow ? ICONS.follow : ICONS.unfollow} />
        </button>
      </div>
    </header>
  );
}

/** The game guide, for the operator and host: each stage, challenge and step of the game, following its progress. */
export default function GameGuide() {
  const { gameId, gameData, resources } = useGameData();
  usePageTitle(`Guide: ${gameData.title}`);
  const { folds, follow, changeFollow, expandAll, collapseAll, connected, solved } = useFollowingFolds();
  const [viewing, setViewing] = useState<string>();

  if (!gameData.gameGuide) {
    return (
      <div className="game-guide">
        <main className="guide-main">
          <p>This game has no guide.</p>
          <Link to={`/game/${gameId}`}>Back to the game</Link>
        </main>
      </div>
    );
  }

  const tile = gameData.tileGraphic === undefined ? undefined : resources[gameData.tileGraphic];
  return (
    <div className="game-guide" style={{ fontFamily: gameData.gameContainerStyle.fontFamily }}>
      <Header
        title={gameData.title}
        connected={connected}
        follow={follow}
        onFollow={changeFollow}
        onExpandAll={expandAll}
        onCollapseAll={collapseAll}
      />
      <main className="guide-main">
        <div className="guide-intro">
          {tile && <img src={tile} alt="" />}
          <p>{gameData.description}</p>
        </div>
        {gameData.stages.map((stage, index) => (
          <Stage key={stage.id} stage={stage} number={index + 1} solved={solved} folds={folds} onView={setViewing} />
        ))}
      </main>
      <ImageViewer src={viewing} onClose={() => setViewing(undefined)} />
    </div>
  );
}
