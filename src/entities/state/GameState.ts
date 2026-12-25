import { NO_PLAYERS, type PlayerCounts } from "../../components/camera/PlayerRegistry";
import type { PublishedPositions } from "../../components/camera/PositionPublisher";
import { GameOverviewPurposeSequence } from "../../components/core/logic/GameClickUtils";
import { isDefined } from "../../util/ObjectUtils";
import type { RuleEvent } from "../../components/core/logic/GameRuleUtils";
import type {
  GameAction,
  GameDespawnAction,
  GameFeedbackAction,
  GameOverviewScenePurpose,
  GameSpawnAction,
} from "../data/scenes/GameSceneData";
import type { GameClueData } from "../data/scenes/GameClueData";
import type { GameTrigger } from "../data/scenes/GameTriggerData";
import type { GameMediaAction } from "../data/scenes/GameVideoData";
import type { ResolvedEffect } from "../data/scenes/GameEffectData";
import type { GameData } from "../data/GameData";
import type { GameChallengeId } from "../data/GameChallengeData";
import type { GameStageId } from "../data/GameStageData";
import type { GameStageState } from "./GameStageState";
import type { GameWeatherType, ResolvedWeather } from "../data/scenes/GameWeatherData";
import type { ScreenCorners } from "../../vision/qr/QrGeometry";
import type { Point } from "../../vision/VisionTypes";

/**
 * Identifies one scene, and so its state: `overview:<purpose>`, `stage:<stageId>:shared`, or
 * `challenge:<stageId>:<challengeId>:<purpose>`. A scene's reset scene adds `/reset` to its scope.
 */
export type SceneScope = string;

/** A sound or reward a rule asked for, waiting for the game to play it. */
export interface QueuedEffect {
  /** Identifies it, so it is played once however often the state is worked out; ids only grow. */
  id: number;
  /** What to play. */
  effect: GameFeedbackAction;
  /** How long to wait before playing it, worked out when its rule fired. */
  delayMs: number;
  /** The scene whose rule asked for it. */
  scope: SceneScope;
  /** The event its rule fired with. */
  event: RuleEvent;
  /** The running action that ends once it has played, if one waits on it. */
  actionId?: number;
}

/** An action with a `delayMs`, waiting for the game to run it. Sounds and rewards are {@link QueuedEffect}s instead. */
export interface DelayedAction {
  /** Identifies it, as a {@link QueuedEffect}'s id does. */
  id: number;
  /** The scene whose rule it belongs to. */
  scope: SceneScope;
  /** Which run of the scene the rule fired in: the action is dropped if the scene has moved on from it. */
  run: number;
  /** What to do. */
  action: GameAction;
  /** How long to wait, worked out when its rule fired. */
  delayMs: number;
  /** What expressions see as `event`: the event the rule fired with. */
  event: RuleEvent;
  /** Where the action is in the game's rules, for error messages. */
  where: string;
  /** The running action it starts once its wait is over, if it is one. */
  actionId?: number;
}

/** An effect a rule has started, waiting for the game to play it. */
export interface QueuedVisualEffect {
  /** Identifies it, as a {@link QueuedEffect}'s id does. */
  id: number;
  /** The scene whose rule started it. */
  scope: SceneScope;
  /** Which run of the scene the rule fired in: it is dropped if the scene has moved on from it. */
  run: number;
  /** What to play, its times worked out: an effect, or a spawn or despawn. */
  effect: ResolvedEffect | GameSpawnAction | GameDespawnAction | GameMediaAction;
  /** The event its rule fired with. */
  event: RuleEvent;
  /** Where the action is in the game's rules, for error messages. */
  where: string;
  /** The running action that ends with it, if one waits on it. */
  actionId?: number;
}

/**
 * An action that something waits on: one with a `name`, or a group, or one in a group. It ends once what it started
 * has finished, and then its name's `actionEnd` rules fire and its group moves on.
 */
export interface RunningAction {
  /** Identifies it, from the same sequence as queued effects. */
  id: number;
  /** The scene whose rule started it. */
  scope: SceneScope;
  /** Which run of the scene: it is dropped, without ending, if the scene has moved on. */
  run: number;
  /** The action. */
  action: GameAction;
  /** The event its rule fired with. */
  event: RuleEvent;
  /** Where the action is in the game's rules, for error messages. */
  where: string;
  /** The group it is in, if any. */
  parent?: number;
  /** For a series: the index of the action running now. For a parallel group: how many are still running. */
  progress?: number;
}

/** A rule that fired, for a debug recording to say what the game did as well as what it saw. */
export interface FiredRule {
  /** Counts up from 1 as rules fire, so the recorder can tell which it hasn't had. */
  seq: number;
  /** The scene whose rule it is. */
  scope: SceneScope;
  /** The rule's place in its scene's rules. */
  ruleIndex: number;
  /** The rule's trigger, as written. */
  on: GameTrigger;
  /** The element it fired for, if any. */
  element?: string;
  /** The interaction or event that fired it, if any. */
  interaction?: string;
  /** The player's number, if a player fired it. */
  player?: number;
  /** The player's stable id, if a player fired it. */
  playerId?: number;
}

/** Where a video with an id has got to, for rules (`game.videos.<id>`) and templates. */
export interface VideoState {
  /** The playback position, in seconds, to a tenth. */
  time: number;
  /** Its length in seconds, once known. */
  duration: number | undefined;
  /** Whether it is playing. */
  playing: boolean;
  /** Whether it has played to its end (until it plays or seeks again). */
  ended: boolean;
  /** Whether enough is loaded to know its length and first frame. */
  loaded: boolean;
}

/** The QR codes the camera can see, for rules and templates, in % of the scene box; codes in the order they appeared. */
export interface PublishedQr {
  /** How many codes there are. */
  count: number;
  /** Their texts, as a line of CSV. */
  csv: string;
  /** Their texts. */
  texts: string[];
  /** Each code's corners in its own orientation: its top left, top right, bottom right and bottom left. */
  corners: Point[][];
  /** Each code's corners by where they are on screen. */
  screenCorners: ScreenCorners[];
}

/** A scene's `qrScanning` action's setting, for the run of the scene it was made in. */
export interface QrScanningOverride {
  /** The scene's run when it was set. */
  run: number;
  /** Whether to read codes. */
  on: boolean;
}

/** What a scene's weather actions have done to its weather, for the run of the scene they were made in. */
export interface WeatherOverride {
  /** The scene's run when they were made. */
  run: number;
  /** Whether `clearWeather` was used, and the milliseconds it takes to fade; the scene's declared weather is gone. */
  clearedFadeMs?: number;
  /** The types `stopWeather` has stopped, with the milliseconds each takes to fade. */
  stopped: Partial<Record<GameWeatherType, number>>;
  /** The weather `startWeather` has started, by type, over the scene's declared weather. */
  started: Partial<Record<GameWeatherType, ResolvedWeather>>;
}

/** No QR codes. */
export const NO_QR: PublishedQr = { count: 0, csv: "", texts: [], corners: [], screenCorners: [] };

/** The clue scrolls a run of a scene has shown: they lapse as the run ends. */
export interface SceneClues {
  /** The scene that showed them. */
  scope: SceneScope;
  /** The run of the scene they were shown in. */
  run: number;
  /** Each clue shown, once by name, its latest showing's text winning. */
  shown: GameClueData[];
  /** The clue showing, if one is. */
  showing?: ShowingClue;
}

/** Which clue scroll is showing. */
export interface ShowingClue {
  /** The clue's name. */
  name: string;
  /** A number that is new each time a clue is shown, even the same one again. */
  serial: number;
}

/** What lasts only while the game is open, and is never saved with its progress. */
export interface GameSession {
  /** The scopes of the reset scenes finished since the game was loaded. */
  finishedResets: SceneScope[];
  /** Whether every reset scene counts as finished, so none shows: a play-testing aid (`skipResets`). */
  skipResets: boolean;
  /** Sounds and rewards rules have asked for, until the game plays them. */
  effects: QueuedEffect[];
  /** Effects rules have started, until the game plays them. */
  visualEffects: QueuedVisualEffect[];
  /** Actions rules have delayed, until the game starts waiting for them. */
  delayedActions: DelayedAction[];
  /** Named actions and groups that have started and not yet ended, by id. */
  runningActions: Record<number, RunningAction>;
  /** How many players there are. Updated only as it changes, as an update re-renders the game. */
  players: PlayerCounts;
  /** Where each player stands, by number, quantised and rate-limited, as an update re-renders the game. */
  playerPositions: PublishedPositions;
  /** Each video on screen with an id, by id. Updated a few times a second while one plays. */
  videos: Record<string, VideoState>;
  /** The QR codes the camera can see. Updated as they come and go, and a few times a second while they move. */
  qr: PublishedQr;
  /** Scenes whose `qrScanning` action has turned reading QR codes on or off, until the scene next starts (`run`). */
  qrScanning: Record<SceneScope, QrScanningOverride>;
  /** What scenes' weather actions have done to their weather, until the scene next starts (`run`). */
  weather: Record<SceneScope, WeatherOverride>;
  /** The clue scrolls shown in one run of a scene, and the one showing, until another scene shows one. */
  clues?: SceneClues;
  /** The id the next queued effect or delayed action gets. */
  nextEffectId: number;
  /**
   * How many times each scene has started or ended: as it is shown, as it closes, and as it resets. What a scene starts
   * (its timers, template animations, delays and effects) belongs to one run, and ends with it.
   */
  sceneRuns: Record<SceneScope, number>;
  /** The latest rules fired while they are being logged for a debug recording, oldest first; kept short. */
  firedRules: FiredRule[];
  /**
   * A challenge the player chose to go to, which its open stage shows (with its chunk) in place of the first unsolved
   * chunk, until that chunk is solved or the stage closes. Null shows the stage's challenges in order.
   */
  focusedChallenge: {
    /** The stage the challenge is in. */
    stageId: GameStageId;
    /** The challenge to show. */
    challengeId: GameChallengeId;
  } | null;
}

/** A session with nothing in it, as a game starts or loads. */
export const newGameSession = (): GameSession => ({
  finishedResets: [],
  skipResets: false,
  effects: [],
  visualEffects: [],
  delayedActions: [],
  runningActions: {},
  players: NO_PLAYERS,
  playerPositions: {},
  videos: {},
  qr: NO_QR,
  qrScanning: {},
  weather: {},
  nextEffectId: 1,
  sceneRuns: {},
  firedRules: [],
  focusedChallenge: null,
});

/** Runtime progress of a game: its definition, per-stage progress, what is currently showing, and scene states. */
export interface GameState {
  /** The authored definition of the game being played. */
  gameData: GameData;
  /** Progress for each stage, in authored order. */
  stages: GameStageState[];
  /** What the player is currently looking at. */
  current: {
    /** The stage being played, or null while an overview is showing. */
    stageId: GameStageId | null;
    /** The overview scene showing when no stage is active. */
    overviewScene: GameOverviewScenePurpose | null;
  };
  /** Each scene's own state, by scope. A scene with no entry uses its component's `initialState`. */
  sceneStates: Record<SceneScope, Record<string, unknown>>;
  /** What lasts only while the game is open. */
  session: GameSession;
}

/**
 * Creates the starting state for a game: all challenges unsolved, and the first overview scene showing.
 * With sequential config (the default) only the first stage is unlocked; otherwise all are.
 * @throws if the game has no overview scene to start from
 */
export function createBlankGameState(game: GameData): GameState {
  const stages: GameStageState[] = game.stages.map((stage, index) => ({
    stage: stage,
    availability: (game.config?.sequential ?? true) ? (index === 0 ? "unlocked" : "locked") : "unlocked",
    completion: "ready",
    challengeStates: stage.challenges.map((challenge) => ({
      challenge: challenge,
      succeeded: false,
    })),
  }));

  const overviewScene = GameOverviewPurposeSequence.find((purpose) => game.scenes.some((d) => purpose === d.purpose));
  if (!isDefined(overviewScene)) {
    throw new Error(`No initial overview scene found, from: ${GameOverviewPurposeSequence.join(", ")}`);
  }

  return {
    gameData: game,
    stages: stages,
    current: {
      stageId: null,
      overviewScene,
    },
    sceneStates: {},
    session: newGameSession(),
  };
}
