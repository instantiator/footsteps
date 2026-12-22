import { isDefined } from "../../../util/ObjectUtils";

/** The part of a sound to play, in seconds into it: from `start` (default its beginning) to `stop` (default its end). */
export interface AudioRange {
  /** Seconds in to start from. */
  start?: number;
  /** Seconds in to stop at. */
  stop?: number;
}

/**
 * Keeps an audio element to a range: it starts at `start`, and at `stop` it pauses and fires `ended`, as at its end,
 * so whatever waits for its end needn't know. A timer set as it plays, rather than `timeupdate` (about 4 a second),
 * stops it close to `stop`.
 */
export const clipAudio = (audio: HTMLAudioElement, { start, stop }: AudioRange): void => {
  if (isDefined(start)) audio.currentTime = start;
  if (!isDefined(stop)) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(check, ((stop - audio.currentTime) * 1000) / (audio.playbackRate || 1));
  };
  const check = () => {
    if (audio.currentTime < stop - 0.02) return schedule();
    audio.pause();
    audio.dispatchEvent(new Event("ended"));
  };
  audio.addEventListener("playing", schedule);
  audio.addEventListener("pause", () => clearTimeout(timer));
};

/**
 * Logs why a sound didn't play. A format this browser can't play (or a missing file) is told apart from the browser
 * blocking sound until the page is clicked.
 */
export const warnUnplayed = (where: string, resource: string, error: unknown): void => {
  if (error instanceof DOMException && error.name === "NotSupportedError")
    console.warn(
      `${where}: this browser can't play "${resource}": it doesn't support the format, or the file is missing`,
    );
  else console.warn(`${where}: "${resource}" didn't play (the page may need a click first):`, error);
};

/**
 * Plays a sound effect once, fire and forget, or only the `range` of it given.
 * @returns the playing audio, or undefined (after logging) if it could not play, e.g. blocked by the browser.
 */
export const playAudio = async (
  res: string,
  range: AudioRange = {},
): Promise<
  | {
      /** The URL that is playing. */
      resource: string;
      /** The playing element, to pause or listen to. */
      audio: HTMLAudioElement;
    }
  | undefined
> => {
  const audio = new Audio(res);
  clipAudio(audio, range);
  try {
    await audio.play();
    return { resource: res, audio };
  } catch (err) {
    warnUnplayed("Sound", res, err);
    return undefined;
  }
};
