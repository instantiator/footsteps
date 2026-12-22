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
 * Plays a sound effect once, fire and forget.
 * @returns the playing audio, or undefined (after logging) if it could not play, e.g. blocked by the browser.
 */
export const playAudio = async (
  res: string,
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
  try {
    await audio.play();
    return { resource: res, audio };
  } catch (err) {
    warnUnplayed("Sound", res, err);
    return undefined;
  }
};
