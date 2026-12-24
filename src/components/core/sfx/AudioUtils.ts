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

/** How often a fade changes an audio element's volume. */
const FADE_STEP_MS = 50;

/**
 * Moves an audio element's volume from `from` to `to` over `ms`, in steps, as `volume` can't be animated.
 * @returns a promise settled once it gets there; at once for no time
 */
export const fadeAudio = (audio: HTMLAudioElement, from: number, to: number, ms: number): Promise<void> =>
  new Promise((done) => {
    const started = performance.now();
    const step = () => {
      const progress = ms > 0 ? Math.min(1, (performance.now() - started) / ms) : 1;
      audio.volume = from + (to - from) * progress;
      if (progress < 1) setTimeout(step, FADE_STEP_MS);
      else done();
    };
    step();
  });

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

/** The sounds {@link playAudio} has started that haven't ended, so they can all be stopped as the game closes. */
const sounding = new Set<HTMLAudioElement>();

/** Silences every sound {@link playAudio} has started, music included, as the game closes. */
export const stopAllAudio = (): void => {
  sounding.forEach((audio) => audio.pause());
  sounding.clear();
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
  sounding.add(audio);
  audio.addEventListener("ended", () => sounding.delete(audio), { once: true });
  try {
    await audio.play();
    return { resource: res, audio };
  } catch (err) {
    // One stopped as the game closed, before it began, didn't fail
    if (sounding.delete(audio)) warnUnplayed("Sound", res, err);
    return undefined;
  }
};
