import { useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";
import type { GameState, VideoState } from "../../../entities/state/GameState";
import { completeChallenge } from "../logic/GameStateUtils";
import { getShownScenes } from "../logic/RenderDataUtils";
import type { SceneScope } from "../../../entities/state/GameState";
import type { fireRules } from "../logic/GameRuleUtils";
import { finishReset, NO_EVENT } from "../logic/RuleActions";
import { passesBetween, skippedTo } from "./MediaActions";
import { releaseVideo, sceneScopeOf, sceneVideos, showDebugControls } from "./VideoElements";

/** Fires a scene's rules, picking the event each one fires with. */
type FireRules = (scope: SceneScope, pick: Parameters<typeof fireRules>[3]) => void;

/** The events that change what a video's state says. */
const STATE_EVENTS = ["loadedmetadata", "play", "pause", "seeked", "timeupdate", "ended"] as const;

/** The video an event happened on, if it was one in a scene. (Media events don't bubble, so they are captured.) */
const sceneVideoOf = (event: Event): HTMLVideoElement | undefined =>
  event.target instanceof HTMLVideoElement && sceneScopeOf(event.target) !== undefined ? event.target : undefined;

/** What a video's state says now. */
export const videoStateOf = (video: HTMLVideoElement): VideoState => ({
  time: Math.round(video.currentTime * 10) / 10,
  duration: Number.isFinite(video.duration) ? video.duration : undefined,
  playing: !video.paused && !video.ended,
  ended: video.ended,
  loaded: video.readyState >= HTMLMediaElement.HAVE_METADATA,
});

/** Whether two video states would read the same to rules. */
const sameState = (a: VideoState | undefined, b: VideoState): boolean =>
  a !== undefined && (Object.keys(b) as (keyof VideoState)[]).every((key) => a[key] === b[key]);

/** Records a video's state in the session, unless it reads the same as before. */
const withVideo = (state: GameState, id: string, video: VideoState | undefined): GameState => {
  const videos = state.session.videos;
  if (video === undefined ? !(id in videos) : sameState(videos[id], video)) return state;
  const next = Object.fromEntries(Object.entries(videos).filter(([key]) => key !== id));
  if (video !== undefined) next[id] = video;
  return { ...state, session: { ...state.session, videos: next } };
};

/** Completes the scene a video plays in: its challenge, or the reset scene it is. Other scenes have nothing to complete. */
export const completeSceneOf = (state: GameState, scope: string): GameState => {
  const scene = getShownScenes(state).find((shown) => shown.scope === scope);
  if (scene?.isReset) return finishReset(state, scope);
  if (scene?.stageId === undefined || scene.challengeId === undefined) return state;
  return completeChallenge(state, scene.stageId, scene.challengeId);
};

/** Applies a video's simple properties as it loads: where it starts (`data-video-start`) and when (`data-video-delay`). */
const startVideo = (video: HTMLVideoElement, timers: Set<ReturnType<typeof setTimeout>>): void => {
  const start = Number(video.dataset.videoStart ?? 0);
  if (start > 0) video.currentTime = start;
  if (video.dataset.videoDelay === undefined) return;
  const timer = setTimeout(
    () => {
      timers.delete(timer);
      if (video.isConnected)
        video.play().catch((error: unknown) => console.warn(`Video ${video.id} didn't play:`, error));
    },
    Number(video.dataset.videoDelay) || 0,
  );
  timers.add(timer);
};

/** Shows every scene video's controls in debug mode, including those that load while it is on. */
function useDebugControls(debug: boolean) {
  useEffect(() => {
    sceneVideos().forEach((video) => showDebugControls(video, debug));
    const onLoad = (event: Event) => {
      const video = sceneVideoOf(event);
      if (video) showDebugControls(video, debug);
    };
    document.addEventListener("loadstart", onLoad, true);
    return () => document.removeEventListener("loadstart", onLoad, true);
  }, [debug]);
}

/** Releases videos as their scenes leave the page, and forgets their state. */
function useVideoRelease(setGameState: Dispatch<SetStateAction<GameState>>) {
  useEffect(() => {
    const observer = new MutationObserver((mutations) => {
      const removed = mutations
        .flatMap(({ removedNodes }) => [...removedNodes])
        .flatMap((node) =>
          node instanceof HTMLVideoElement
            ? [node]
            : node instanceof Element
              ? [...node.querySelectorAll("video")]
              : [],
        )
        .filter((video) => !video.isConnected);
      removed.forEach(releaseVideo);
      const ids = removed.map(({ id }) => id).filter((id) => id !== "");
      if (ids.length > 0) setGameState((state) => ids.reduce((next, id) => withVideo(next, id, undefined), state));
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [setGameState]);
}

/** Fires a video's `passes` rules, in every shown scene, for points between where it was and where it is. */
const firePasses = (
  video: HTMLVideoElement,
  [before, now]: [number, number],
  { state, fire }: { state: GameState; fire: FireRules },
): void => {
  for (const { scope, component } of getShownScenes(state)) {
    // Only fire where a rule passes here, as firing changes the state, and this runs every frame
    if (!(component.rules ?? []).some(({ on }) => passesBetween(on, video, before, now))) continue;
    fire(scope, (trigger) => (passesBetween(trigger, video, before, now) ? { ...NO_EVENT, id: video.id } : undefined));
  }
};

/**
 * Checks, every frame while a scene video plays (and once as one seeks), which `passes` points each has gone past
 * since the frame before. A seek that skips its passes starts the next check from where it left the video.
 */
function usePasses(stateRef: RefObject<GameState>, fire: FireRules) {
  useEffect(() => {
    const last = new WeakMap<HTMLVideoElement, number>();
    let frame = 0;
    const check = () => {
      frame = 0;
      const videos = sceneVideos();
      videos.forEach((video) => {
        const now = video.currentTime;
        const before = skippedTo.get(video) ?? last.get(video) ?? now;
        skippedTo.delete(video);
        last.set(video, now);
        if (now > before) firePasses(video, [before, now], { state: stateRef.current, fire });
      });
      if (videos.some((video) => !video.paused)) frame = requestAnimationFrame(check);
    };
    const wake = (event: Event) => {
      if (frame === 0 && sceneVideoOf(event)) frame = requestAnimationFrame(check);
    };
    ["play", "seeked"].forEach((type) => document.addEventListener(type, wake, true));
    return () => {
      ["play", "seeked"].forEach((type) => document.removeEventListener(type, wake, true));
      cancelAnimationFrame(frame);
    };
  }, [stateRef, fire]);
}

/** What the scene videos need from the game's rules. */
interface VideoRules {
  setGameState: Dispatch<SetStateAction<GameState>>;
  stateRef: RefObject<GameState>;
  fire: FireRules;
}

/**
 * Runs the videos in scenes' templates: applies their simple properties as they load, keeps each one's state (by id)
 * in the session for rules, completes a scene when a video marked `data-video-completes-scene` ends, shows controls
 * in debug mode, fires `passes` rules, and releases videos as they leave.
 */
export function useSceneVideos(debug: boolean, { setGameState, stateRef, fire }: VideoRules) {
  useDebugControls(debug);
  useVideoRelease(setGameState);
  usePasses(stateRef, fire);
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const onEvent = (event: Event) => {
      const video = sceneVideoOf(event);
      if (!video) return;
      if (event.type === "loadedmetadata") startVideo(video, timers);
      const scope = sceneScopeOf(video)!;
      const completes = event.type === "ended" && video.hasAttribute("data-video-completes-scene");
      setGameState((state) => {
        const next = video.id === "" ? state : withVideo(state, video.id, videoStateOf(video));
        return completes ? completeSceneOf(next, scope) : next;
      });
    };
    STATE_EVENTS.forEach((type) => document.addEventListener(type, onEvent, true));
    return () => {
      STATE_EVENTS.forEach((type) => document.removeEventListener(type, onEvent, true));
      timers.forEach(clearTimeout);
    };
  }, [setGameState]);
}
