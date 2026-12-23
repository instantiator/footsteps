import type { GameSoundAction } from "../../../entities/data/scenes/GameSceneData";
import { isDefined } from "../../../util/ObjectUtils";
import { fadeAudio, playAudio } from "./AudioUtils";

/** The sounds rules are playing, by resource name, so `stopSound` can find them. */
const playing = new Map<string, Set<HTMLAudioElement>>();

/** Stops an audio element as if it had reached its end, so whatever waits for its end carries on. */
const stopAudio = (audio: HTMLAudioElement): void => {
  audio.pause();
  audio.dispatchEvent(new Event("ended"));
};

/**
 * Stops the sounds rules are playing from a resource, each falling silent over `fadeMs` first; each one's action ends.
 * A fading sound is no longer counted as playing, so its scene closing doesn't cut the fade short.
 */
export const stopRuleSound = (name: string, fadeMs = 0): void => {
  const sounds = playing.get(name);
  sounds?.forEach((audio) => {
    if (fadeMs <= 0) return stopAudio(audio);
    sounds.delete(audio);
    void fadeAudio(audio, audio.volume, 0, fadeMs).then(() => stopAudio(audio));
  });
};

/**
 * Plays a rule's sound, or its `start` to `stop`, calling `end` once it has played, been stopped, or failed to play.
 * A `loop` plays it again until stopped; `fadeInMs` rises from silence. With `stopWithScene`, it stops once
 * `shown` says its scene has closed.
 */
export const playRuleSound = async (
  { sound, start, stop, stopWithScene, loop, fadeInMs }: GameSoundAction,
  url: string,
  end: () => void,
  shown: () => boolean,
): Promise<void> => {
  const started = await playAudio(url, { start, stop });
  if (!isDefined(started)) return end();
  const { audio } = started;
  audio.loop = loop === true;
  if (isDefined(fadeInMs)) void fadeAudio(audio, 0, 1, fadeInMs);
  const sounds = playing.get(sound) ?? new Set();
  playing.set(sound, sounds.add(audio));
  const finish = () => {
    sounds.delete(audio);
    end();
  };
  audio.addEventListener("ended", finish, { once: true });
  audio.addEventListener("error", finish, { once: true });
  if (stopWithScene)
    audio.addEventListener("timeupdate", () => {
      if (sounds.has(audio) && !shown()) stopAudio(audio);
    });
};
