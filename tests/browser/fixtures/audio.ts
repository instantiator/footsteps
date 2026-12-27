import type { Page } from "@playwright/test";

/** Records every sound and video the page plays, and its source, for {@link played} and {@link stillPlaying}. */
export const recordPlays = (page: Page) =>
  page.addInitScript(() => {
    const played: string[] = [];
    const media: HTMLMediaElement[] = [];
    Object.assign(window, { played, media });
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      played.push(this.src);
      media.push(this);
      return play.call(this);
    };
  });

/** Whether a sound or video whose source matches the pattern is still playing. */
export const stillPlaying = (page: Page, pattern: RegExp) =>
  page.evaluate(
    (source) =>
      (window as unknown as { media: HTMLMediaElement[] }).media.some(
        (element) => !element.paused && new RegExp(source).test(element.src),
      ),
    pattern.source,
  );

/** The sources played so far, oldest first, separated by spaces. */
export const played = (page: Page) => page.evaluate(() => (window as unknown as { played: string[] }).played.join(" "));

/** How many times a source matching the pattern has played. */
export const timesPlayed = async (page: Page, pattern: RegExp) =>
  (await played(page)).split(" ").filter((source) => pattern.test(source)).length;
