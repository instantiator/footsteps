import _ from "lodash";
import { useReward } from "partycles";
import { useMediaQuery } from "@uidotdev/usehooks";
import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import type { GameOverviewScenePurpose, GameSoundAction } from "../../entities/data/scenes/GameSceneData";
import type { GameChallengeId } from "../../entities/data/GameChallengeData";
import type { GameId, GameRewardData } from "../../entities/data/GameData";
import type { GameChallengeAnswerValidation } from "../../entities/data/GameChallengeSolution";
import type { GameStageId } from "../../entities/data/GameStageData";
import type { SceneScope, GameSession, GameState, QueuedEffect } from "../../entities/state/GameState";
import { RecorderContext } from "../../debug/RecorderContext";
import { usePlayTest } from "./PlayTestContext";
import PlayTestProvider from "./PlayTestProvider";
import { useGameData } from "../../providers/GameDataHook";
import { useSceneResources } from "./SceneResourcesHook";
import useGameMusic from "../../providers/GameMusicHook";
import { useGameState } from "../../providers/GameStateHook";
import { PlayerRegistryContext } from "../../providers/PlayerRegistryContext";
import { isDefined } from "../../util/ObjectUtils";
import GameSceneComponent, { type LayerHint } from "./scene/GameSceneComponent";
import { centreOnScreen, resolveTargets } from "./effects/EffectTargets";
import { PLACEMENT_WAIT_FRAMES, awaitsPlacement } from "./layout/FloorPlacement";
import type { PlayerEffects } from "./effects/PlayerEffects";
import "./Game.css";
import GameStylesheets from "./GameStylesheets";
import GameLayersLayout, { type GameLayers, type QrLayoutSettings } from "./layout/GameLayersLayout";
import {
  challengesResetOnReturn,
  resolveAvatarMode,
  resolveSceneMode,
  resolveTransition,
  resolveSpectators,
} from "./logic/AvatarModeUtils";
import { SpectatorsContext } from "../../providers/SpectatorsContext";
import { leaveTitleScreen } from "./logic/GameClickUtils";
import { findChallengeState } from "./logic/GameDataUtils";
import type { SceneDomEvent } from "./logic/TemplateUtils";
import { completeChallenge, resetChallenge, validateAnswer } from "./logic/GameStateUtils";
import { answerShown } from "./logic/HudNavigation";
import {
  getSceneKey,
  getLayeredRenderData,
  getShownScenes,
  type GameSceneRenderData,
  type LayeredGameSceneRenderData,
} from "./logic/RenderDataUtils";
import { playAudio } from "./sfx/AudioUtils";
import RewardBurst from "./sfx/RewardBurst";
import { useGameRules } from "./GameRulesHook";
import { ManualTriggersContext } from "./ManualTriggersHook";
import type { OnQrCodes } from "./QrRulesHook";
import type { SceneQr } from "./layout/QrScanning";
import { resolveEventTarget } from "./logic/RuleActions";
import { resolveQr } from "./logic/QrSettings";
import { shownWeather } from "./logic/WeatherSettings";
import WakeLockNotice from "./WakeLockNotice";
import useAppConfig from "../../providers/AppConfigHook";
import { chosenFloorSize } from "../camera/FloorCalibration";
import { floorScale } from "../camera/FloorSize";

/**
 * Submits an answer to a challenge.
 * @returns true if the answer solves the challenge, otherwise the reasons it was wrong (possibly none)
 */
export type GameAnswerFunction = (
  stageId: GameStageId,
  challengeId: GameChallengeId,
  answer: string,
) => GameChallengeAnswerValidation[] | true;

/** The URL of a named resource, or undefined if the game doesn't name one or it doesn't resolve. */
const resourceUrl = (resources: Record<string, string>, key: string | undefined) =>
  isDefined(key) ? resources[key] : undefined;

/** The ids of the stages the player has completed. */
const completedStageIds = (gameState: GameState): GameStageId[] =>
  gameState.stages.filter((s) => s.completion === "completed").map((s) => s.stage.id);

/** Rewards completed stages, and plays music and sound effects as the player moves around the game, as the game data says. */
function useGameFeedback(reducedMotion: boolean) {
  const { gameState } = useGameState();
  const { resources } = useGameData();
  const { playMusic } = useGameMusic();
  const { sounds, reward: rewardData } = gameState.gameData;
  const { reward } = useReward("reward-element", rewardData?.animation ?? "fireworks", {
    particleCount: rewardData?.particleCount ?? 200,
  });

  // Previous values, to react only to changes; refs because nothing renders from them.
  // Progress starts from the loaded state, so continuing a saved game doesn't replay its rewards.
  const progressTracker = useRef(completedStageIds(gameState));
  const overviewTracker = useRef<GameOverviewScenePurpose | null>(null);
  const stageIdTracker = useRef<GameStageId | null>(null);

  useEffect(() => {
    const newProgress = completedStageIds(gameState);
    if (!_.isEqual(newProgress, progressTracker.current)) {
      if (isDefined(rewardData) && !reducedMotion) reward();
      const completed = resourceUrl(resources, sounds?.stageCompletedSoundResource);
      if (isDefined(completed)) playAudio(completed);
      progressTracker.current = newProgress;
    }
  }, [gameState, reward, rewardData, resources, sounds, reducedMotion]);

  useEffect(() => {
    const overviewScene = gameState.current.overviewScene;
    if (overviewScene === overviewTracker.current) return;
    const opening = resourceUrl(resources, sounds?.openingMusicResource);
    const closing = resourceUrl(resources, sounds?.closingMusicResource);
    if (overviewScene === "game-overview-stages" && isDefined(opening)) playMusic(opening);
    if (overviewScene === "game-overview-complete" && isDefined(closing)) playMusic(closing);
    overviewTracker.current = overviewScene;
  }, [gameState, playMusic, resources, sounds]);

  useEffect(() => {
    const stageId = gameState.current.stageId;
    if (stageId === stageIdTracker.current) return;
    const opened = resourceUrl(resources, sounds?.stageOpenedSoundResource);
    if (isDefined(stageId) && isDefined(opened)) playAudio(opened);
    stageIdTracker.current = stageId;
  }, [gameState, resources, sounds]);
}

/** A celebration a rule asked for, while it shows. */
interface ShownReward {
  id: number | string;
  reward: GameRewardData;
  /** Where on screen it starts; the middle of the game if not given. */
  at?: { x: number; y: number };
  /** The running action that ends once it has shown, if one waits on it. */
  actionId?: number;
}

/** The mouse's feet, while they show: the player when the mouse plays. */
const mouseAvatars = (): Element[] => [...document.querySelectorAll(".mouse-feet-avatar:not([hidden])")];

/**
 * The rewards a rule's reward action shows: one from each element or player it targets (the mouse's feet, if the
 * mouse is playing), or one from the middle of the game if it has none. So does one whose element has gone by now, as
 * rewards outlive their scene.
 * @returns undefined while a floor item it starts from hasn't been placed yet, as it isn't where it's drawn
 */
const rewardsFor = (
  { id, effect, scope, event, actionId }: QueuedEffect,
  reward: GameRewardData,
  { shownScopes, playerEffects }: { shownScopes: SceneScope[]; playerEffects: PlayerEffects },
  waitForPlacement: boolean,
): ShownReward[] | undefined => {
  const selector = "reward" in effect ? resolveEventTarget(effect.target, event, "reward.target") : undefined;
  const choice = "reward" in effect ? effect.players : undefined;
  const players = isDefined(choice) ? playerEffects.wrappersOf(choice, event) : [];
  const elements = isDefined(choice)
    ? players.length > 0
      ? players
      : mouseAvatars()
    : isDefined(selector)
      ? resolveTargets(scope, selector, shownScopes)
      : [];
  if (waitForPlacement && elements.some(awaitsPlacement)) return undefined;
  if (elements.length === 0) return [{ id, reward, actionId }];
  // A player's canvas fills the scene, so its centre would be the middle of the scene, not the player
  const centreOf = (element: Element) =>
    element.classList.contains("player") ? playerEffects.bodyCentre(element) : centreOnScreen(element);
  // ponytail: the bursts start together and last as long, so the first to finish ends the action
  return elements.map((element, index) => ({
    id: `${id}-${index}`,
    reward,
    at: centreOf(element),
    actionId: index === 0 ? actionId : undefined,
  }));
};

/**
 * The longest a reward holds up the action waiting on it: about as long as a burst shows. partycles doesn't always
 * report a burst's end (it pauses while the page is hidden), so a reward ends at this time if it hasn't already.
 */
const REWARD_END_MS = 2500;

/** Reports a running action's end, once a sound has played or a reward has shown. */
type OnActionEnd = (actionId: number) => void;

/** For a sound that stops with its scene, whether that scene still shows; undefined for one that plays on. */
const sceneShown = ({ stopWithScene }: GameSoundAction, { scope }: QueuedEffect, state: RefObject<GameState>) =>
  stopWithScene ? () => getShownScenes(state.current).some((scene) => scene.scope === scope) : undefined;

/**
 * Plays a sound, reporting its action's end (if one waits on it) once it has played, or failed to. With `shown`, it
 * stops, and ends, once that says its scene has closed.
 */
const playSound = async (
  resource: string,
  actionId: number | undefined,
  onActionEnd: OnActionEnd,
  shown?: () => boolean,
) => {
  const playing = await playAudio(resource);
  const end = () => {
    if (isDefined(actionId)) onActionEnd(actionId);
  };
  if (!isDefined(playing)) return end();
  const { audio } = playing;
  audio.addEventListener("ended", end, { once: true });
  audio.addEventListener("error", end, { once: true });
  if (shown)
    audio.addEventListener("timeupdate", function stopWithScene() {
      if (shown()) return;
      audio.pause();
      audio.removeEventListener("timeupdate", stopWithScene);
      end();
    });
};

/**
 * Plays the sounds and rewards rules queue: each once, after its `delayMs`, alongside any others, then drops it from
 * the queue. Rewards aren't shown to players who prefer reduced motion; their sounds still play. Each reports the end
 * of the action waiting on it, if any: a sound once it has played, a reward once it has shown (or at once, if not shown).
 * @returns the rewards showing now, to render
 */
function useRuleEffects(reducedMotion: boolean, playerEffects: PlayerEffects, onActionEnd: OnActionEnd) {
  const { gameState, setGameState } = useGameState();
  const { resources } = useGameData();
  const [shown, setShown] = useState<ShownReward[]>([]);
  // The highest id played; ids only grow, so a queue worked out twice (as React may) plays nothing twice
  const playedRef = useRef(0);
  const timersRef = useRef(new Set<ReturnType<typeof setTimeout>>());
  const { effects } = gameState.session;
  const stateRef = useRef(gameState);
  useEffect(() => {
    stateRef.current = gameState;
  }, [gameState]);

  useEffect(() => {
    const fresh = effects.filter(({ id }) => id > playedRef.current);
    if (fresh.length === 0) return;
    playedRef.current = Math.max(...fresh.map(({ id }) => id));
    for (const queued of fresh) {
      const { effect } = queued;
      const timer = setTimeout(() => {
        timersRef.current.delete(timer);
        if ("sound" in effect)
          void playSound(resources[effect.sound], queued.actionId, onActionEnd, sceneShown(effect, queued, stateRef));
        else if (!reducedMotion) {
          const show = (frames: number) => {
            const shownScopes = getShownScenes(stateRef.current).map((scene) => scene.scope);
            const context = { shownScopes, playerEffects };
            const bursts = rewardsFor(queued, effect.reward, context, frames < PLACEMENT_WAIT_FRAMES);
            if (bursts) setShown((rewards) => [...rewards, ...bursts]);
            else requestAnimationFrame(() => show(frames + 1));
          };
          show(0);
          const { actionId } = queued;
          if (isDefined(actionId)) timersRef.current.add(setTimeout(() => onActionEnd(actionId), REWARD_END_MS));
        } else if (isDefined(queued.actionId)) onActionEnd(queued.actionId);
      }, queued.delayMs);
      timersRef.current.add(timer);
    }
    const played = playedRef.current;
    setGameState((state) => ({
      ...state,
      session: { ...state.session, effects: state.session.effects.filter(({ id }) => id > played) },
    }));
  }, [effects, resources, reducedMotion, setGameState, playerEffects, onActionEnd]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach((timer) => clearTimeout(timer));
  }, []);

  const done = useCallback(
    ({ id, actionId }: Pick<ShownReward, "id" | "actionId">) => {
      setShown((rewards) => rewards.filter((reward) => reward.id !== id));
      if (isDefined(actionId)) onActionEnd(actionId);
    },
    [onActionEnd],
  );
  return { shown, done };
}

/**
 * Enter or Space on the title screen moves on, as a click does. Only when nothing has focus,
 * so focused buttons and inputs keep their own keys.
 */
function useTitleScreenKeys() {
  const { gameState, setGameState } = useGameState();
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.key !== "Enter" && event.key !== " ") || event.target !== document.body) return;
      const next = leaveTitleScreen(gameState);
      if (!isDefined(next)) return;
      event.preventDefault();
      setGameState(next);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [gameState, setGameState]);
}

/** What the scenes call when the player answers, or something happens in a template. */
interface SceneHandlers {
  /** Submits an answer to a challenge. */
  onAnswer: GameAnswerFunction;
  /** Responds to an event inside a scene's template. */
  onSceneEvent: (scope: SceneScope, event: SceneDomEvent) => void;
}

/** One scene component per render datum, for the given layer. */
const createSceneComponents = (
  renderData: (GameSceneRenderData | undefined)[] | undefined,
  layerHint: LayerHint,
  handlers: SceneHandlers,
): ReactNode[] | undefined =>
  renderData
    ?.filter(isDefined)
    .map((renderDatum) => (
      <GameSceneComponent
        key={`${renderDatum.stageId}-${renderDatum.challengeId}-scene-component`}
        render={renderDatum}
        layerHint={layerHint}
        onAnswer={handlers.onAnswer}
        onSceneEvent={(event) => handlers.onSceneEvent(renderDatum.scope, event)}
      />
    ));

/** Background and foreground nodes for the overview, stage, and challenge layers. */
const createLayers = (renderData: LayeredGameSceneRenderData, handlers: SceneHandlers): GameLayers => {
  const layer = (data: (GameSceneRenderData | undefined)[] | undefined) => ({
    backgroundLayerNodes: createSceneComponents(data, "background", handlers),
    foregroundLayerNodes: createSceneComponents(data, "foreground", handlers),
  });
  return {
    overview: layer([renderData.overviewRenderData]),
    stage: layer([renderData.stageRenderData]),
    challenges: layer(renderData.challengesRenderData),
  };
};

/**
 * The callback function used when an answer is submitted (or tested) by a scene component.
 * Accepts the answer, and if correct, updates the game state to complete the challenge.
 *
 * @returns true if the answer is correct (ie. the challenge is completed), or an array of validations.
 *
 * NB. Not all incorrect answers result in validations.
 * An empty array of validation also indicates an incorrect answer.
 */
function useAnswerHandler(): GameAnswerFunction {
  const { gameState, setGameState } = useGameState();
  return useCallback(
    (stageId, challengeId, answer): GameChallengeAnswerValidation[] | true => {
      const challengeState = findChallengeState(gameState, stageId, challengeId);
      if (challengeState.succeeded) {
        return true; // ignore further attempts to submit an answer to a succeeded challenge
      }
      const validations = validateAnswer(challengeState.challenge, answer);
      if (validations !== true) {
        return validations;
      }
      setGameState(completeChallenge(gameState, stageId, challengeId));
      return true;
    },
    [gameState, setGameState],
  );
}

/** The avatar, layout, transition, spectator, QR and weather settings for the scenes shown, the same objects while they are. */
function useSceneSettings(state: GameState, renderData: LayeredGameSceneRenderData, onQr: OnQrCodes) {
  const { gameData, session } = state;
  const { setGameState } = useGameState();
  const qr = useQrSettings(renderData, session, onQr);
  const settings = useMemo(() => {
    const resets = challengesResetOnReturn(gameData, renderData) ?? [];
    const onReturnElsewhere = () =>
      setGameState((state) =>
        resets.reduce((reset, { stageId, challengeId }) => resetChallenge(reset, stageId!, challengeId!), state),
      );
    return {
      layout: {
        avatar: resolveAvatarMode(gameData, renderData),
        sceneMode: resolveSceneMode(gameData, renderData),
        transition: resolveTransition(gameData, renderData),
      },
      spectators: {
        settings: resolveSpectators(gameData, renderData),
        ...(resets.length > 0 && { onReturnElsewhere }),
      },
    };
  }, [gameData, renderData, setGameState]);
  const weather = useMemo(() => shownWeather(state), [state]);
  return useMemo(() => ({ ...settings, layout: { ...settings.layout, qr, weather } }), [settings, qr, weather]);
}

/** How the scenes shown read QR codes, and where the codes the camera reads go, with the challenges they answer. */
function useQrSettings(
  renderData: LayeredGameSceneRenderData,
  { qrScanning: overrides, playerPositions }: GameSession,
  onQrCodes: OnQrCodes,
): QrLayoutSettings {
  const settings = useMemo(() => resolveQr(renderData, overrides), [renderData, overrides]);
  // Read when a code is typed in, so moving players don't change the settings
  const positionsRef = useRef(playerPositions);
  useEffect(() => {
    positionsRef.current = playerPositions;
  }, [playerPositions]);
  const playerAt = useCallback(() => positionsRef.current[1], []);
  const onCodes = useCallback<QrLayoutSettings["onCodes"]>(
    (codes, now) => onQrCodes(codes, now, settings.autoSubmit),
    [onQrCodes, settings.autoSubmit],
  );
  return useMemo(() => ({ ...settings, onCodes, playerAt }), [settings, onCodes, playerAt]);
}

/**
 * The render data for the game state, with the person-scale sizes of the chosen camera's measured floor and the
 * resource URLs of the scenes on screen; the key of those scenes; and whether their required resources are in.
 */
const useRenderData = (gameState: GameState, gameId: GameId) => {
  const { resources, ready, progress } = useSceneResources(gameState);
  // The floor is measured on the calibration page, so it can't change while the game runs
  const { defaultFloor } = useAppConfig();
  const scale = useMemo(() => floorScale(chosenFloorSize(defaultFloor)), [defaultFloor]);
  const renderData = useMemo(
    () => getLayeredRenderData(gameState, resources, gameId, scale),
    [gameState, resources, gameId, scale],
  );
  const loading = useMemo(() => ({ ready, progress }), [ready, progress]);
  return { renderData, sceneKey: useSceneKey(gameId, renderData), loading };
};

/**
 * The key of the scenes showing, which changes when any of them does. The debug recorder, if there is one, is told
 * of each change, so a recording says where it was played.
 */
const useSceneKey = (game: GameId, renderData: LayeredGameSceneRenderData): string => {
  const recorder = useContext(RecorderContext);
  const scenes = useMemo(() => getSceneKey(renderData), [renderData]);
  useEffect(() => recorder?.setScene({ game, scenes }), [recorder, game, scenes]);
  return scenes;
};

/** The game's box: the whole page, but for a thin margin, clipping what strays outside. */
const containerStyle = { position: "absolute", inset: "5px", overflow: "hidden" } as const;

/** How long a keyword typed in the HUD stays in view as a QR code, so QR rules see it come and go. */
const KEYWORD_QR_MS = 1000;

/** A keyword as a small QR code in the middle of the scene, in % of the scene box. */
const keywordQr = (text: string, id: number): SceneQr => ({
  id,
  text,
  corners: [
    { x: 45, y: 45 },
    { x: 55, y: 45 },
    { x: 55, y: 55 },
    { x: 45, y: 55 },
  ],
});

/**
 * Takes a keyword typed in the HUD: it answers each challenge on screen, and shows as a QR code for a moment, so QR
 * rules fire for it as for a code the camera reads (eg. one too damaged to read).
 */
function useKeyword(onQrCodes: OnQrCodes): (keyword: string) => void {
  const { setGameState } = useGameState();
  // Below the QR sim panel's ids, which count down from -1
  const nextId = useRef(-1_000_000);
  return useCallback(
    (keyword: string) => {
      setGameState((state) => answerShown(state, keyword));
      onQrCodes([keywordQr(keyword, nextId.current--)], performance.now(), []);
      // ponytail: a camera scan in the meantime clears it sooner, which only ends it early
      setTimeout(() => onQrCodes([], performance.now(), []), KEYWORD_QR_MS);
    },
    [setGameState, onQrCodes],
  );
}

/**
 * The game itself: builds layered render data from the game state, and hands it to {@link GameLayersLayout}
 * along with the click handling, feedback (music, sound effects, rewards), title screen keys, and the play-test
 * settings the HUD can change (debug, player size, motion gain).
 */
export default function Game() {
  const playTest = usePlayTest();
  const { debug } = playTest.settings;
  const { gameId } = useGameData();
  const { gameState } = useGameState();
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  useGameFeedback(reducedMotion);
  useTitleScreenKeys();

  const onAnswer = useAnswerHandler();
  const { renderData, sceneKey, loading } = useRenderData(gameState, gameId);
  const rules = useGameRules(debug);
  const { onSceneEvent, playerEffects, onActionEnd } = rules;
  const ruleRewards = useRuleEffects(reducedMotion, playerEffects, onActionEnd);
  const onKeyword = useKeyword(rules.onQrCodes);
  const layers = useMemo(
    () => createLayers(renderData, { onAnswer, onSceneEvent }),
    [renderData, onAnswer, onSceneEvent],
  );
  const { layout, spectators } = useSceneSettings(gameState, renderData, rules.onQrCodes);

  return (
    <div id="game-container" style={{ ...containerStyle, ...gameState.gameData.gameContainerStyle }}>
      <GameStylesheets />
      <WakeLockNotice active={!gameState.stages.every((stage) => stage.completion === "completed")} />
      <div
        id="reward-element"
        style={{ position: "absolute", top: "50vh", left: "50vw", width: 0, height: 0, pointerEvents: "none" }}
      />
      {ruleRewards.shown.map(({ id, reward, at, actionId }) => (
        <RewardBurst key={id} id={id} reward={reward} at={at} onDone={() => ruleRewards.done({ id, actionId })} />
      ))}
      <PlayTestProvider playTest={playTest}>
        <PlayerRegistryContext.Provider value={rules.players}>
          <ManualTriggersContext.Provider value={rules.manualTriggers}>
            <SpectatorsContext.Provider value={spectators}>
              <GameLayersLayout
                debug={debug}
                onToggleDebug={playTest.toggleDebug}
                onKeyword={onKeyword}
                gameLayers={layers}
                sceneKey={sceneKey}
                loading={loading}
                {...layout}
                cameraRules={rules.cameraRules}
                onPlayerInteraction={rules.onPlayerInteraction}
                onPlayerPositions={rules.onPlayerPositions}
              />
            </SpectatorsContext.Provider>
          </ManualTriggersContext.Provider>
        </PlayerRegistryContext.Provider>
      </PlayTestProvider>
    </div>
  );
}
