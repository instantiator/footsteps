import type { GameTrigger } from "../../../entities/data/scenes/GameTriggerData";
import type {
  GameMediaAction,
  GameResourceAction,
  GameSpeechAction,
  GameVideoAction,
  GameVideoPassesTrigger,
} from "../../../entities/data/scenes/GameVideoData";
import type { ResourceCache } from "../../../providers/ResourceCache";
import { sceneRoots } from "../logic/TemplateUtils";
import { caricaturesIn, runSpeechAction, speechSelector } from "../scene/Caricature";

/**
 * Where a seek that skips its passes left each video: the passes check starts from there, rather than from where the
 * video was before the jump.
 */
export const skippedTo = new WeakMap<HTMLVideoElement, number>();

/** The selector a video action names. */
const selectorOf = (action: GameVideoAction): string =>
  "play" in action ? action.play : "pause" in action ? action.pause : "resume" in action ? action.resume : action.seek;

/** The videos in a scene matching a selector. */
export const videosIn = (scope: string, selector: string): HTMLVideoElement[] =>
  sceneRoots(scope).flatMap((root) =>
    [...root.querySelectorAll(selector)].filter((element) => element instanceof HTMLVideoElement),
  );

/** Whether a media action is one a caricature carries out. */
const isSpeech = (action: GameMediaAction): action is GameSpeechAction =>
  ["speak", "stopSpeaking", "pauseSpeaking", "resumeSpeaking"].some((key) => key in action);

/**
 * Whether a media action can be carried out now: a resource action at once, a video or caricature action once its
 * elements have rendered, as a scene's run reaches the screen before its template's content does.
 */
export const mediaReady = (scope: string, action: GameMediaAction): boolean => {
  if ("load" in action || "unload" in action) return true;
  if (isSpeech(action)) return caricaturesIn(scope, speechSelector(action)).length > 0;
  return videosIn(scope, selectorOf(action)).length > 0;
};

/** Plays videos, ending (via `settle`) when the first reaches its end or is released; at once if none will play. */
const playVideos = (videos: HTMLVideoElement[], settle: (element?: Element) => void, where: string): void => {
  videos.forEach((video) => {
    const ended = () => settle(video);
    video.addEventListener("ended", ended, { once: true });
    video.addEventListener("emptied", ended, { once: true });
    video.play().catch((error: unknown) => {
      console.warn(
        `${where}: ${video.id || "a video"} didn't play (a video with sound needs muted, or a click):`,
        error,
      );
      settle(video);
    });
  });
};

/** Loads or unloads a resource in the game's cache; `settle` ends the action once it is done. */
const runResourceAction = (
  action: GameResourceAction,
  where: string,
  settle: () => void,
  cache: ResourceCache | undefined,
): void => {
  if ("unload" in action || !cache) {
    if ("unload" in action) cache?.forget(action.unload);
    return settle();
  }
  cache.blob(action.load).then(settle, (error: unknown) => {
    console.warn(`${where}: resource "${action.load}" couldn't be loaded:`, error);
    settle();
  });
};

/** Pauses, seeks, plays or resumes a scene's videos; `settle` ends the action (for play and resume, at their end). */
const runVideoAction = (
  { scope, action, where }: { scope: string; action: GameVideoAction; where: string },
  settle: (element?: Element) => void,
): void => {
  const videos = videosIn(scope, selectorOf(action));
  if (videos.length === 0) console.warn(`${where}: "${selectorOf(action)}" matches no video in the scene`);
  const moveTo = "seek" in action ? action.to : "play" in action ? action.from : undefined;
  videos.forEach((video) => {
    if ("pause" in action) video.pause();
    if ("seek" in action && action.skipPasses) skippedTo.set(video, action.to);
    if (moveTo !== undefined) video.currentTime = moveTo;
  });
  if (("play" in action || "resume" in action) && videos.length > 0) return playVideos(videos, settle, where);
  settle();
};

/**
 * Carries out a video, caricature or resource action on its scene's videos or caricatures, or on the game's cache.
 * `settle` ends the action: once the resource is in for `load`, when a video ends for `play` and `resume`, when its
 * sound ends for `speak`, and at once for the others.
 * @param media the resource cache; resource names to their URLs, for the sounds caricatures say; and what to do
 * once a `speak` is said right to its end
 */
export const runMediaAction = (
  queued: { scope: string; action: GameMediaAction; where: string },
  settle: (element?: Element) => void,
  {
    cache,
    resources,
    onSpoken,
  }: { cache: ResourceCache | undefined; resources: Record<string, string>; onSpoken?: () => void },
): void => {
  const { action } = queued;
  if ("load" in action || "unload" in action) runResourceAction(action, queued.where, () => settle(), cache);
  else if (isSpeech(action)) runSpeechAction({ ...queued, action }, () => settle(), resources, onSpoken);
  else runVideoAction({ ...queued, action }, settle);
};

/** Whether a trigger is a video's passing a point between two positions, `before` (excluded) and `now`. */
export const passesBetween = (
  trigger: GameTrigger,
  video: HTMLVideoElement,
  before: number,
  now: number,
): trigger is GameVideoPassesTrigger =>
  "video" in trigger && trigger.passes > before && trigger.passes <= now && video.matches(trigger.video);
