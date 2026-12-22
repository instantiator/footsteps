/** Audio formats some browsers can't play: Ogg, Opus and WebM audio in older Safari, and the rest outside Safari or Windows. */
const UNPORTABLE_AUDIO = ["aif", "aiff", "amr", "caf", "mid", "midi", "oga", "ogg", "opus", "spx", "weba", "wma"];

/** A warning for an audio file that some browsers can't play, or undefined. */
export function audioFormatWarning(target: string): string | undefined {
  const extension = /\.(\w+)(?:[?#].*)?$/.exec(target)?.[1].toLowerCase();
  if (extension === undefined || !UNPORTABLE_AUDIO.includes(extension)) return undefined;
  return `some browsers can't play .${extension} audio: use mp3, m4a (AAC), wav or flac, which they all play`;
}
