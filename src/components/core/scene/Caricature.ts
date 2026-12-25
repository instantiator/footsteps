import type { GameSpeechAction } from "../../../entities/data/scenes/GameVideoData";
import { sceneRoots } from "../logic/TemplateUtils";
import { clipAudio, warnUnplayed } from "../sfx/AudioUtils";
import { layoutCaricature } from "./CaricatureLayout";
import { SPEAKING_ATTRIBUTE, startMotion } from "./CaricatureMotion";
import "./Caricature.css";

/** Marks a template element as a caricature: a figure made of parts, each a child with a `data-role`. */
export const CARICATURE_SELECTOR = "[data-caricature]";

/** Each arm's jerk period, by its place among the arms: unequal, so the arms sometimes move together and sometimes not. */
const JERK_MS = [700, 1100, 900, 1300];

/** A part's size in the drawing's pixels: an image's natural size once it has loaded, otherwise its laid-out size. */
const sizeOf = (element: HTMLElement): { width: number; height: number } | undefined => {
  const [width, height] =
    element instanceof HTMLImageElement
      ? [element.complete ? element.naturalWidth : 0, element.naturalHeight]
      : [element.offsetWidth, element.offsetHeight];
  return width > 0 && height > 0 ? { width, height } : undefined;
};

/** Caricatures already warned about, so a template that re-renders each frame warns once. */
const warned = new WeakSet<Element>();

/** Lays out one caricature, once all its parts have a size; warns, once, if its parts can't be laid out. */
const layOut = (caricature: HTMLElement): void => {
  const elements = [...caricature.querySelectorAll<HTMLElement>(":scope > [data-role]")];
  const sizes = elements.map(sizeOf);
  if (sizes.some((size) => size === undefined)) return;
  const layout = layoutCaricature(
    elements.map((element, index) => ({
      id: element.id || undefined,
      role: element.dataset.role ?? "",
      ...sizes[index]!,
      attach: element.dataset.attach,
      offset: element.dataset.offset,
      mirror: element.hasAttribute("data-mirror"),
    })),
  );
  if (typeof layout === "string") {
    if (!warned.has(caricature)) console.warn(`Caricature ${caricature.id ? `#${caricature.id}` : ""}: ${layout}`);
    warned.add(caricature);
    return;
  }
  caricature.style.aspectRatio = String(layout.aspectRatio);
  let arms = 0;
  elements.forEach((element, index) => {
    const part = layout.parts[index];
    const { style } = element;
    style.left = `${part.left}%`;
    style.top = `${part.top}%`;
    style.width = `${part.width}%`;
    style.height = `${part.height}%`;
    style.transformOrigin = part.pivot;
    style.setProperty("--caricature-side", String(part.side));
    if (element.dataset.role === "arm") style.setProperty("--caricature-jerk", `${JERK_MS[arms++ % JERK_MS.length]}ms`);
    if (element.hasAttribute("data-mirror")) style.setProperty("scale", "-1 1");
  });
};

/**
 * Lays out the caricatures in a rendered template: run after each render, as the render rewrites their styles, and
 * as their images load. Sized in percent of their box, they scale as one item, however the template sizes them.
 */
export const layoutCaricatures = (root: ParentNode): void =>
  root.querySelectorAll<HTMLElement>(CARICATURE_SELECTOR).forEach(layOut);

/** Lays out the caricature an image that has just loaded belongs to, if any. */
export const layoutOnLoad = (event: { target: EventTarget | null }): void => {
  const caricature = event.target instanceof Element ? event.target.parentElement : null;
  if (caricature?.matches(CARICATURE_SELECTOR)) layOut(caricature as HTMLElement);
};

/** A paused speech's `data-speaking` value. */
const PAUSED = "paused";

/** Each speaking caricature's sound, if it has one, and how to end the `speak` action it belongs to. */
const speeches = new Map<Element, { audio?: HTMLAudioElement; end: () => void }>();

/** The caricatures in a scene matching a selector. */
export const caricaturesIn = (scope: string, selector: string): HTMLElement[] =>
  sceneRoots(scope).flatMap((root) =>
    [...root.querySelectorAll<HTMLElement>(selector)].filter((element) => element.matches(CARICATURE_SELECTOR)),
  );

/** Stops a caricature speaking: its parts go back to rest, its sound stops, and its `speak` action ends. */
const stopSpeaking = (caricature: Element): void => {
  const speech = speeches.get(caricature);
  speeches.delete(caricature);
  caricature.removeAttribute(SPEAKING_ATTRIBUTE);
  speech?.audio?.pause();
  speech?.end();
};

/** Stops the caricatures speaking in a template, as its scene closes. */
export const stopSpeakingIn = (root: ParentNode): void =>
  root.querySelectorAll(`[${SPEAKING_ATTRIBUTE}]`).forEach(stopSpeaking);

/** Stops the caricatures that have left the page speaking, paused or not: run after a render may have removed them. */
export const stopDisconnected = (): void =>
  [...speeches.keys()].filter((caricature) => !caricature.isConnected).forEach(stopSpeaking);

/** Pauses or resumes a caricature's speech, and its sound: paused, its parts rest. */
const pauseOrResume = (caricature: Element, pause: boolean, where: string): void => {
  if (
    !caricature.hasAttribute(SPEAKING_ATTRIBUTE) ||
    pause === (caricature.getAttribute(SPEAKING_ATTRIBUTE) === PAUSED)
  )
    return;
  caricature.setAttribute(SPEAKING_ATTRIBUTE, pause ? PAUSED : "");
  const audio = speeches.get(caricature)?.audio;
  if (!audio) return;
  if (pause) return audio.pause();
  audio.play().catch((error: unknown) => warnUnplayed(where, audio.src, error));
};

/** The caricatures a speech action names. */
export const speechSelector = (action: GameSpeechAction): string =>
  "speak" in action
    ? action.speak
    : "stopSpeaking" in action
      ? action.stopSpeaking
      : "pauseSpeaking" in action
        ? action.pauseSpeaking
        : action.resumeSpeaking;

/**
 * Makes a scene's caricatures speak, pause, resume or stop. `speak` leaves those already speaking as they are, and plays its sound
 * once for the rest, which stop as it ends, fails, or finds them gone with their scene; `settle` ends the action then,
 * or at once if there's no sound or no one to say it. The others end at once. `onSpoken` runs as well only if the
 * sound plays right to its end (or its `audioStop`), or at once if there is no sound for those who started speaking.
 * ponytail: caricatures that speak together share one sound, so stopping one of them stops it for all.
 */
export const runSpeechAction = (
  { scope, action, where }: { scope: string; action: GameSpeechAction; where: string },
  settle: () => void,
  resources: Record<string, string>,
  onSpoken?: () => void,
): void => {
  const selector = speechSelector(action);
  const caricatures = caricaturesIn(scope, selector);
  if (caricatures.length === 0) console.warn(`${where}: "${selector}" matches no caricature in the scene`);
  if (!("speak" in action)) {
    if ("stopSpeaking" in action) caricatures.forEach(stopSpeaking);
    else caricatures.forEach((caricature) => pauseOrResume(caricature, "pauseSpeaking" in action, where));
    return settle();
  }
  const quiet = caricatures.filter((caricature) => !caricature.hasAttribute(SPEAKING_ATTRIBUTE));
  quiet.forEach((caricature) => caricature.setAttribute(SPEAKING_ATTRIBUTE, ""));
  const url = action.audio === undefined ? undefined : resources[action.audio];
  if (quiet.length === 0 || url === undefined) {
    quiet.forEach((caricature) => startMotion(caricature));
    if (quiet.length > 0) onSpoken?.();
    return settle();
  }

  const audio = new Audio(url);
  quiet.forEach((caricature) => startMotion(caricature, audio));
  clipAudio(audio, { start: action.audioStart, stop: action.audioStop });
  const finish = () => quiet.forEach(stopSpeaking);
  quiet.forEach((caricature) => speeches.set(caricature, { audio, end: settle }));
  audio.addEventListener(
    "ended",
    () => {
      finish();
      onSpoken?.();
    },
    { once: true },
  );
  audio.addEventListener("error", finish, { once: true });
  audio.addEventListener("timeupdate", () => {
    if (!quiet.some((caricature) => caricature.isConnected)) finish();
  });
  audio.play().catch((error: unknown) => {
    warnUnplayed(where, action.audio ?? url, error);
    finish();
  });
};

/** A morph callback: keeps a speaking caricature speaking, though its template doesn't say so. */
export const keepSpeaking = (attribute: string, _node: Element, mutation: "update" | "remove"): boolean =>
  !(mutation === "remove" && attribute === SPEAKING_ATTRIBUTE);
