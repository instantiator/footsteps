import type { GameData } from "../../../entities/data/GameData";
import type { GameStageData } from "../../../entities/data/GameStageData";
import {
  GAME_INTERACTIONS,
  type GameAction,
  type GameSceneBase,
  type GameFeedbackAction,
  type GameRule,
  type GameSceneMode,
} from "../../../entities/data/scenes/GameSceneData";
import {
  type GameInteractTrigger,
  type GameTrigger,
  type GameWhenTrigger,
} from "../../../entities/data/scenes/GameTriggerData";
import type { GameMediaAction } from "../../../entities/data/scenes/GameVideoData";
import { type GameAvatarMode, type GameSceneAvatarData } from "../../../entities/data/scenes/GameAvatarData";
import { isDefined } from "../../../util/ObjectUtils";
import { compileGameExpression, type GameExpression } from "./GameExpressionUtils";
import {
  checkEffectEnd,
  checkInteractTrigger,
  checkSelector,
  effectProblem,
  needsPlayerProblem,
  rewardProblem,
  slideSources,
  unfireableRuleProblem,
} from "./GameEffectCompile";
import { boundsSources } from "../layout/FloorValues";
import { avatarOver, declaredChoice } from "./AvatarModeUtils";
import { actionsWithin, isEntering, triggerInteractions, type GameExpressions } from "./GameRuleUtils";
import { renamedKeyProblems } from "./RenamedKeys";
import { checkQrTrigger } from "./QrRuleCompile";
import { checkManualTriggers } from "./ManualTriggerCompile";
import { checkSceneWeather, weatherActionProblem } from "./WeatherRuleCompile";
import { resetSceneOf, resolveNamedResets, unknownResetNames } from "./NamedResets";
import { EVENT_TARGET, isMediaAction } from "./RuleActions";
import { checkChunksAre2D, checkOneCameraPerChunk, declaredSceneMode } from "./ChunkChecks";

/** Actions that act on the scene's own challenge, so only make sense on challenge scenes. */
const CHALLENGE_ACTIONS = ["completeChallenge", "answer", "resetChallenge"] as const;

/** A scene to check, with a readable path to it for error messages. */
interface SceneToCompile {
  scene: Pick<GameSceneBase, "component" | "avatar" | "resetScene" | "weather">;
  path: string;
  isChallenge: boolean;
  /** Whether it is a reset scene, where `finishReset` can be used. */
  isReset: boolean;
  /** The avatar modes that could ever be on while it shows. */
  modes: Set<GameAvatarMode>;
}

/** What a scene inherits its avatar mode from, when it doesn't say. */
type ModeInheritance = {
  /** The modes a broader scene or the game could turn on; undefined if none says. */
  inherited: GameAvatarMode[] | undefined;
  /** The modes scenes shown alongside it could turn on, which could then be on for it too. */
  alongside: GameAvatarMode[];
};

/** A declared mode and its fallback, which could each be on. */
const modesOf = (avatar: GameSceneAvatarData | undefined): GameAvatarMode[] | undefined => {
  const choice = declaredChoice(avatar);
  return choice && [choice.mode, ...(isDefined(choice.fallback) ? [choice.fallback] : [])];
};

/**
 * The avatar modes that could ever be on for a scene, by the inheritance in `AvatarModeUtils.ts`.
 * ponytail: a union over everything that could apply, so it can only miss an error, never raise a false one.
 */
const possibleModes = (avatar: GameSceneAvatarData | undefined, { inherited, alongside }: ModeInheritance) =>
  new Set([...(modesOf(avatar) ?? inherited ?? ["mouse"]), ...alongside]);

/** A scene, followed by its reset scene, and theirs, each using its own avatar setting over its parent's. */
const withResets = (target: SceneToCompile, inheritance: ModeInheritance): SceneToCompile[] => {
  const reset = resetSceneOf(target.scene);
  if (!isDefined(reset)) return [target];
  const merged = avatarOver(target.scene.avatar, reset.avatar);
  return [
    target,
    ...withResets(
      {
        ...target,
        scene: { ...reset, avatar: merged },
        path: `${target.path} › resetScene`,
        isReset: true,
        modes: possibleModes(merged, inheritance),
      },
      inheritance,
    ),
  ];
};

/** The modes several scenes' avatar settings could turn on, or undefined if none declares a mode. */
const declaredModes = (scenes: Pick<GameSceneBase, "avatar">[]): GameAvatarMode[] | undefined => {
  const modes = scenes.flatMap(({ avatar }) => modesOf(avatar) ?? []);
  return modes.length === 0 ? undefined : modes;
};

/** A scene's place in the game, with what it inherits. */
type ScenePlace = Pick<SceneToCompile, "path" | "isChallenge"> & ModeInheritance;

/** A scene to check, and its reset scenes, at their place in the game. */
const compilable = (scene: SceneToCompile["scene"], { path, isChallenge, ...inheritance }: ScenePlace) =>
  withResets(
    { scene, path, isChallenge, isReset: false, modes: possibleModes(scene.avatar, inheritance) },
    inheritance,
  );

/** A stage's scenes to check, with what they inherit. */
const stageScenes = (
  stage: GameStageData,
  s: number,
  fromOverview: GameAvatarMode[] | undefined,
  sceneFromOverview: GameSceneMode | undefined,
): SceneToCompile[] => {
  const stagePath = `stages[${s}] (${stage.id})`;
  const challengeModes = stage.challenges.map((challenge) => declaredModes(challenge.scenes) ?? []);
  const chunkOf = (c: number) => Math.floor(c / (stage.challengeChunking ?? 1));
  checkOneCameraPerChunk(stage, stagePath, challengeModes, chunkOf);
  checkChunksAre2D(stage, stagePath, sceneFromOverview, chunkOf);
  const inherited = declaredModes(stage.scenes ?? []) ?? fromOverview;
  return [
    ...(stage.scenes ?? []).flatMap((scene, d) =>
      compilable(scene, {
        path: `${stagePath} › scenes[${d}] (${scene.purpose})`,
        isChallenge: false,
        inherited: fromOverview,
        alongside: challengeModes.flat(),
      }),
    ),
    ...stage.challenges.flatMap((challenge, c) =>
      challenge.scenes.flatMap((scene, d) =>
        compilable(scene, {
          path: `${stagePath} › challenges[${c}] (${challenge.id}) › scenes[${d}] (${scene.purpose})`,
          isChallenge: true,
          inherited,
          alongside: challengeModes.filter((_, other) => other !== c && chunkOf(other) === chunkOf(c)).flat(),
        }),
      ),
    ),
  ];
};

/** Every scene in the game, overview, stage and challenge, and their reset scenes, with its path. */
const allScenes = (gameData: GameData): SceneToCompile[] => {
  const fromGame = modesOf(gameData.modules?.avatar);
  const fromOverview = declaredModes(gameData.scenes) ?? fromGame;
  return [
    ...gameData.scenes.flatMap((scene, d) =>
      compilable(scene, {
        path: `scenes[${d}] (${scene.purpose})`,
        isChallenge: false,
        inherited: fromGame,
        alongside: [],
      }),
    ),
    ...gameData.stages.flatMap((stage, s) =>
      stage.showOverview === true
        ? stageScenes(stage, s, fromOverview, declaredSceneMode(gameData.scenes) ?? gameData.modules?.scene)
        : stageScenes(stage, s, fromGame, gameData.modules?.scene),
    ),
  ];
};

/** The camera interactions that were renamed with an `-enter` suffix, named in the error for old game data. */
const RENAMED_INTERACTIONS = ["hand", "foot", "head", "body", "any"];

/**
 * Checks that every interaction an interact trigger names exists.
 * @throws naming `where`, and the new name of an interaction that was renamed
 */
const checkInteractions = (trigger: GameInteractTrigger, where: string): void => {
  const names: readonly string[] = triggerInteractions(trigger);
  for (const name of names) {
    if (GAME_INTERACTIONS.some((interaction) => interaction === name)) continue;
    const hint = RENAMED_INTERACTIONS.includes(name) ? `; "${name}" is now "${name}-enter"` : "";
    throw new Error(`${where}: there is no interaction "${name}"${hint}`);
  }
};

/**
 * Checks that a trigger's `holdMs` is a time to stay over the element, on entering interactions only.
 * @throws naming `where` if not
 */
const checkHold = (trigger: GameInteractTrigger, where: string): void => {
  if (!isDefined(trigger.holdMs)) return;
  if (trigger.holdMs < 0) throw new Error(`${where}: a duration can't be negative`);
  const other = triggerInteractions(trigger).find((interaction) => !isEntering(interaction));
  if (isDefined(other)) throw new Error(`${where}: only entering interactions can be held, not "${other}"`);
};

/** A `when` trigger's expression, checking its `forMs`. */
const whenSources = (trigger: GameWhenTrigger, where: string): [string, string][] => {
  if ((trigger.forMs ?? 0) < 0) throw new Error(`${where}.forMs: a duration can't be negative`);
  return [[trigger.when, `${where}.when`]];
};

/** Checks what only an interact or effect end trigger has. */
const checkTrigger = (trigger: GameTrigger, where: string): void => {
  if ("interact" in trigger) {
    checkInteractions(trigger, `${where}.interact`);
    checkHold(trigger, `${where}.holdMs`);
    checkInteractTrigger(trigger, where);
  }
  if ("effectEnd" in trigger) checkEffectEnd(trigger, where);
  if ("qr" in trigger) checkQrTrigger(trigger, where);
  if ("video" in trigger) {
    checkSelector(trigger.video, `${where}.video`);
    if (trigger.passes < 0) throw new Error(`${where}.passes: a video's point can't be negative`);
  }
};

/** The selector and expressions a trigger needs, checking any fixed duration. */
const triggerSources = (trigger: GameTrigger, where: string): [string, string][] => {
  checkTrigger(trigger, where);
  if ("target" in trigger) {
    if (isDefined(trigger.target)) checkSelector(trigger.target, `${where}.target`);
    return "outOfBounds" in trigger ? boundsSources(trigger.outOfBounds, `${where}.outOfBounds`) : [];
  }
  if ("when" in trigger) return whenSources(trigger, where);
  const duration = "every" in trigger ? trigger.every : "after" in trigger ? trigger.after : undefined;
  if (typeof duration === "string") return [[duration, where]];
  if (typeof duration === "number" && duration < 0) throw new Error(`${where}: a duration can't be negative`);
  return [];
};

/** Why a sound or reward can't be played, or undefined if it can. */
const feedbackProblem = (feedback: GameFeedbackAction, gameData: GameData): string | undefined => {
  if ("reward" in feedback) return rewardProblem(feedback);
  return Object.hasOwn(gameData.resources ?? {}, feedback.sound)
    ? undefined
    : `there is no resource "${feedback.sound}" to play`;
};

/** Why an action can't be used on this scene, or undefined if it can. */
const actionProblem = (action: GameAction, target: SceneToCompile, gameData: GameData): string | undefined => {
  const challengeAction = CHALLENGE_ACTIONS.find((name) => name in action);
  if (challengeAction && !target.isChallenge) return `${challengeAction} can only be used on a challenge scene`;
  if ("finishReset" in action && !target.isReset) return "finishReset can only be used on a reset scene";
  if ("enterStage" in action && !gameData.stages.some((stage) => stage.id === action.enterStage)) {
    return `there is no stage "${action.enterStage}"`;
  }
  return weatherActionProblem(action) ?? contentProblem(action, gameData);
};

/** Why a sound, reward, effect, or video or resource action can't be carried out, or undefined if it can. */
const contentProblem = (action: GameAction, gameData: GameData): string | undefined => {
  if ("sound" in action || "reward" in action) return feedbackProblem(action, gameData);
  if (isMediaAction(action)) return mediaProblem(action, gameData);
  return "effect" in action ? effectProblem(action) : undefined;
};

/** Why a video or resource action can't be carried out, or undefined if it can. */
const mediaProblem = (action: GameMediaAction, gameData: GameData): string | undefined => {
  const resource = "load" in action ? action.load : "unload" in action ? action.unload : undefined;
  if (isDefined(resource)) {
    return Object.hasOwn(gameData.resources ?? {}, resource) ? undefined : `there is no resource "${resource}"`;
  }
  const point = "seek" in action ? action.to : "play" in action ? action.from : undefined;
  return (point ?? 0) < 0 ? "a video's point can't be negative" : undefined;
};

/** The keys whose values are the selectors of the videos an action acts on. */
const VIDEO_KEYS: readonly string[] = ["play", "pause", "resume", "seek"];

/** Checks the selector of the videos an action acts on, if it is a video action. */
const checkVideoSelector = (action: GameAction, where: string): void => {
  const [key, selector] = Object.entries(action).find(([name]) => VIDEO_KEYS.includes(name)) ?? [];
  if (typeof selector === "string" && selector !== EVENT_TARGET) checkSelector(selector, `${where}.${key}`);
};

/** An action's times that are expressions: its delay, and an effect's duration and loop length. */
const timeSources = (action: GameAction, where: string): [string, string][] => {
  const times = { durationMs: undefined, cycleMs: undefined, ...action };
  return (["delayMs", "durationMs", "cycleMs"] as const).flatMap((key): [string, string][] => {
    const value = times[key];
    return typeof value === "string" && value !== "indefinite" ? [[value, `${where}.${key}`]] : [];
  });
};

/** The expressions an action needs, checking it is allowed on this scene. */
const actionSources = (
  action: GameAction,
  where: string,
  target: SceneToCompile,
  gameData: GameData,
): [string, string][] => {
  const problem =
    typeof action.delayMs === "number" && action.delayMs < 0
      ? "delayMs can't be negative"
      : (actionProblem(action, target, gameData) ??
        (target.modes.has("camera") ? undefined : needsPlayerProblem(action)));
  if (isDefined(problem)) throw new Error(`${where}: ${problem}`);
  if ("spawn" in action) {
    checkSelector(action.spawn, `${where}.spawn`);
    checkSelector(action.into, `${where}.into`);
  }
  if ("despawn" in action) checkSelector(action.despawn, `${where}.despawn`);
  checkVideoSelector(action, where);
  const times = [...timeSources(action, where), ...slideSources(action, where)];
  if ("set" in action)
    return [
      ...times,
      ...Object.entries(action.set).map(([key, source]): [string, string] => [source, `${where}.set.${key}`]),
    ];
  if ("answer" in action) return [...times, [action.answer, `${where}.answer`]];
  return times;
};

/**
 * Whether an action targets the element its rule fired for, as a target, the copies to despawn, where to spawn, or the
 * videos to play, pause, resume or seek.
 */
const targetsEvent = (action: GameAction): boolean =>
  ("target" in action && action.target === EVENT_TARGET) ||
  Object.entries(action).some(([name, value]) => VIDEO_KEYS.includes(name) && value === EVENT_TARGET) ||
  ("despawn" in action && action.despawn === EVENT_TARGET) ||
  ("into" in action && action.into === EVENT_TARGET);

/** Triggers that fire for no element, so `event` has none for a target to mean. */
const ELEMENTLESS_TRIGGERS = ["start", "every", "after", "when", "manual"] as const;

/** QR triggers that fire for a code alone, with no element. */
const ELEMENTLESS_QR = ["appear", "disappear"];

/**
 * Checks that a rule only targets `"event"` when its trigger can have an element.
 * @throws naming `where` if it can't
 */
const checkEventTargets = ({ on, do: actions }: GameRule, where: string): void => {
  const trigger =
    ELEMENTLESS_TRIGGERS.find((key) => key in on) ??
    ("qr" in on && ELEMENTLESS_QR.includes(on.qr) ? `qr ${on.qr}` : undefined);
  const [, at] = actionsWithin(actions, `${where}.do`).find(([action]) => targetsEvent(action)) ?? [];
  if (isDefined(trigger) && isDefined(at)) {
    throw new Error(`${at}: a ${trigger} rule fires for no element, so "event" means nothing`);
  }
};

/**
 * Checks that a `start` rule doesn't reset its scene: a reset starts the scene again, so it would never stop.
 * @throws naming `where` if it does
 */
const checkStartRule = ({ on, do: actions }: GameRule, where: string): void => {
  const [, at] =
    actionsWithin(actions, `${where}.do`).find(([action]) => "resetState" in action || "resetChallenge" in action) ??
    [];
  if ("start" in on && isDefined(at)) {
    throw new Error(`${at}: a start rule can't reset its own scene, as it would start again and again`);
  }
};

/** Every expression source in a rule, with where it is, checking selectors and actions on the way. */
const ruleSources = (rule: GameRule, where: string, target: SceneToCompile, gameData: GameData): [string, string][] => {
  const sources: [string, string][] = [
    ...triggerSources(rule.on, `${where}.on`),
    ...(rule.if === undefined ? [] : [[rule.if, `${where}.if`] satisfies [string, string]]),
    ...actionsWithin(rule.do, `${where}.do`).flatMap(([action, at]) => actionSources(action, at, target, gameData)),
  ];
  checkStartRule(rule, where);
  checkEventTargets(rule, where);
  const unfireable = unfireableRuleProblem(rule, target.modes);
  if (isDefined(unfireable)) throw new Error(`${where}.on: ${unfireable}`);
  return sources;
};

/** Games whose authors have been warned already: React compiles a game twice in development, as it may in future. */
const warnedGames = new WeakSet<GameData>();

/**
 * Compiles and checks every rule in a game, so a mistake is reported when the game loads, naming the
 * scene and rule it is in.
 * @returns the compiled expressions, by source text
 * @throws on a reset scene name the game doesn't have, the first expression that doesn't parse, invalid selector, negative duration, challenge action
 * outside a challenge scene, or `enterStage` to a stage the game doesn't have
 */
export const compileGameRules = (authored: GameData): GameExpressions => {
  const [renamed] = renamedKeyProblems(authored);
  if (isDefined(renamed)) throw new Error(renamed);
  const gameData = resolveNamedResets(authored);
  const [unknown] = unknownResetNames(gameData);
  if (isDefined(unknown)) throw new Error(unknown);
  const expressions = new Map<string, GameExpression>();
  const scenes = allScenes(gameData);
  for (const target of scenes) {
    checkSceneWeather(target.scene.weather, target.path);
    checkManualTriggers(target.scene.component.manualTriggers, target.scene.component.rules, target.path);
    (target.scene.component.rules ?? []).forEach((rule, r) => {
      for (const [source, where] of ruleSources(rule, `${target.path} › rules[${r}]`, target, gameData)) {
        if (!expressions.has(source)) expressions.set(source, compileGameExpression(source, where));
      }
    });
  }
  if (!warnedGames.has(authored)) {
    warnedGames.add(authored);
    warnUnheardNames(scenes);
    warnTypedAnswersByCamera(scenes);
  }
  return expressions;
};

/**
 * Warns about a dialog or scroll asking for a typed answer in a scene the camera can be on for: camera players turn
 * its pages by hand, but can't type, so someone needs the keyboard.
 */
const warnTypedAnswersByCamera = (scenes: SceneToCompile[]): void => {
  for (const { scene, path, modes } of scenes) {
    const { component } = scene;
    if (!modes.has("camera") || !("contents" in component)) continue;
    component.contents.forEach(({ showInput }, p) => {
      if (showInput)
        console.warn(`${path} › contents[${p}]: a typed answer can't be given by camera, only by keyboard`);
    });
  }
};

/** The names a game's actions have, and the events they raise. */
const namesIn = (scenes: SceneToCompile[]) => {
  const actions = scenes.flatMap(({ scene }) =>
    (scene.component.rules ?? []).flatMap((rule) => actionsWithin(rule.do, "").map(([action]) => action)),
  );
  return {
    named: new Set(actions.flatMap(({ name }) => (isDefined(name) ? [name] : []))),
    raised: new Set(actions.flatMap((action) => ("raise" in action ? [action.raise] : []))),
  };
};

/** Warns about rules following a named action or raised event that nothing in the game names or raises: a typo. */
const warnUnheardNames = (scenes: SceneToCompile[]): void => {
  const { named, raised } = namesIn(scenes);
  for (const { scene, path } of scenes) {
    (scene.component.rules ?? []).forEach(({ on }, r) => {
      const where = `${path} › rules[${r}].on`;
      const name = "actionStart" in on ? on.actionStart : "actionEnd" in on ? on.actionEnd : undefined;
      if (isDefined(name) && !named.has(name)) console.warn(`${where}: no action is named "${name}"`);
      if ("raised" in on && !raised.has(on.raised)) console.warn(`${where}: nothing raises "${on.raised}"`);
    });
  }
};
