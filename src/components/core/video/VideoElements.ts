/** Marks controls the game turned on for debug mode, so it can take them off again and a re-render keeps them. */
export const DEBUG_CONTROLS_ATTRIBUTE = "data-debug-controls";

/** The scene a template's element belongs to, from its nearest scene root. */
export const sceneScopeOf = (element: Element): string | undefined =>
  element.closest<HTMLElement>("[data-scene-scope]")?.dataset.sceneScope;

/** Every video in the game's scenes. */
export const sceneVideos = (): HTMLVideoElement[] => [
  ...document.querySelectorAll<HTMLVideoElement>("[data-scene-scope] video"),
];

/** Shows a video's controls in debug mode, whatever its template says, and takes off those debug mode added. */
export const showDebugControls = (video: HTMLVideoElement, debug: boolean): void => {
  if (debug && !video.controls) {
    video.controls = true;
    video.setAttribute(DEBUG_CONTROLS_ATTRIBUTE, "");
  } else if (!debug && video.hasAttribute(DEBUG_CONTROLS_ATTRIBUTE)) {
    video.controls = false;
    video.removeAttribute(DEBUG_CONTROLS_ATTRIBUTE);
  }
};

/** A morph callback: keeps the controls debug mode gave a video, which its template doesn't have. */
export const keepDebugControls = (attribute: string, node: Element, mutation: "update" | "remove"): boolean =>
  !(
    mutation === "remove" &&
    node instanceof HTMLVideoElement &&
    node.hasAttribute(DEBUG_CONTROLS_ATTRIBUTE) &&
    (attribute === "controls" || attribute === DEBUG_CONTROLS_ATTRIBUTE)
  );

/** A sanitiser hook: videos preload fully unless their template says otherwise, so they don't stall as they play. */
export const preloadVideos = (node: Element): void => {
  if (node.nodeName === "VIDEO" && !node.hasAttribute("preload")) node.setAttribute("preload", "auto");
};

/** Lets go of a video leaving the page, so its decoder and buffers are freed now rather than when it is collected. */
export const releaseVideo = (video: HTMLVideoElement): void => {
  video.pause();
  video.removeAttribute("src");
  video.querySelectorAll("source").forEach((source) => source.remove());
  video.load();
};
