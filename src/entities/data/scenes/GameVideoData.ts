import type { GameClueData } from "./GameClueData";
import type { GameActionBase } from "./GameSceneData";

/**
 * A video passing a point as it plays: its position goes from before `passes` to at or after it, by playing or
 * jumping forward (unless a `seek` skips its passes). Checked every frame, so a point can't be missed.
 */
export interface GameVideoPassesTrigger {
  /** CSS selector for the video, eg. `#intro`. */
  video: string;
  /**
   * The point, in seconds from the video's start.
   *
   * @minimum 0
   */
  passes: number;
}

/**
 * Plays the videos matching a selector, from a point if given, otherwise from where they are. It ends when they reach
 * their end, so a `series` waits for them (or at once, if they can't play). See docs/videos.md.
 */
export interface GamePlayAction extends GameActionBase {
  /** CSS selector for the videos, eg. `#intro`, or `"event"` for the one the rule fired for. */
  play: string;
  /**
   * Where to play from, in seconds; where they are if left out.
   *
   * @minimum 0
   */
  from?: number;
}

/** Pauses the videos matching a selector. Ends at once. */
export interface GamePauseAction extends GameActionBase {
  /** CSS selector for the videos, or `"event"` for the one the rule fired for. */
  pause: string;
}

/** Plays paused videos on from where they are. Ends when they reach their end, as `play` does. */
export interface GameResumeAction extends GameActionBase {
  /** CSS selector for the videos, or `"event"` for the one the rule fired for. */
  resume: string;
}

/** Moves the videos matching a selector to a point, playing or not. Ends at once. */
export interface GameSeekAction extends GameActionBase {
  /** CSS selector for the videos, or `"event"` for the one the rule fired for. */
  seek: string;
  /**
   * The point, in seconds from the start.
   *
   * @minimum 0
   */
  to: number;
  /** Whether points jumped over don't fire `passes` rules. Defaults to false: jumping forward passes them. */
  skipPasses?: boolean;
}

/** Downloads a resource into the game's cache, so a later scene has it at once. Ends when it is in (or fails). */
export interface GameLoadAction extends GameActionBase {
  /** The resource's name, a key of the game's `resources`. */
  load: string;
}

/** Lets go of a resource the cache holds in memory; one kept on disk stays there. Ends at once. */
export interface GameUnloadAction extends GameActionBase {
  /** The resource's name. */
  unload: string;
}

/** Something a rule does to a video. */
export type GameVideoAction = GamePlayAction | GamePauseAction | GameResumeAction | GameSeekAction;

/** Something a rule does to the game's resource cache. */
export type GameResourceAction = GameLoadAction | GameUnloadAction;

/**
 * Makes the caricatures matching a selector speak: their head-tops flap and their arms jerk. With `audio`, it plays
 * that sound and they stop when it ends, as does the action; without, they speak until `stopSpeaking`, and it ends at
 * once. A caricature already speaking is left as it is. See docs/game-data.md.
 */
export interface GameSpeakAction extends GameActionBase {
  /** CSS selector for the caricatures, eg. `#alien`, or `"event"` for the one the rule fired for. */
  speak: string;
  /** The resource name of the sound they say. */
  audio?: string;
  /** Seconds into `audio` to start saying it from; defaults to its beginning. */
  audioStart?: number;
  /** Seconds into `audio` to stop saying it at; defaults to its end. */
  audioStop?: number;
  /**
   * A clue scroll to show once they have said `audio` right to its end, not if they are stopped first or it fails.
   * Without `audio`, it shows as they start speaking.
   */
  clue?: GameClueData;
}

/** Stops the caricatures matching a selector speaking, and their sound. Ends at once, as does the `speak` it cuts short. */
export interface GameStopSpeakingAction extends GameActionBase {
  /** CSS selector for the caricatures, or `"event"` for the one the rule fired for. */
  stopSpeaking: string;
}

/** Pauses the caricatures matching a selector speaking, and their sound: their parts rest. Ends at once. */
export interface GamePauseSpeakingAction extends GameActionBase {
  /** CSS selector for the caricatures, or `"event"` for the one the rule fired for. */
  pauseSpeaking: string;
}

/** Resumes the caricatures matching a selector speaking, and their sound, where `pauseSpeaking` paused them. Ends at once. */
export interface GameResumeSpeakingAction extends GameActionBase {
  /** CSS selector for the caricatures, or `"event"` for the one the rule fired for. */
  resumeSpeaking: string;
}

/** Something a rule does to a caricature. */
export type GameSpeechAction =
  GameSpeakAction | GameStopSpeakingAction | GamePauseSpeakingAction | GameResumeSpeakingAction;

/** Something a rule does to a video, a caricature or the resource cache, which the game carries out on screen. */
export type GameMediaAction = GameVideoAction | GameSpeechAction | GameResourceAction;
