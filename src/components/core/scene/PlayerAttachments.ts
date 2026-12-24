import type { Point } from "../../../vision/VisionTypes";
import { isInRegion } from "../layout/FloorPlacement";
import { FLOOR_AREA_ATTRIBUTE } from "../layout/FloorSurfaceClasses";
import { parseFloorArea } from "../layout/FloorSurfacePlacement";
import { PLAYER_ATTACHMENT_ATTRIBUTE } from "./PlayerAttachmentNames";
import "./PlayerAttachments.css";

/** The class of the layer inside a player (or the pointer's feet) that holds their attachments. */
const LAYER_CLASS = "player-attachments";

/** How far down the body the torso point is, as a fraction of the silhouette's height from its top. */
const TORSO_DEPTH = 0.35;

/** How tall the pointer's feet stand for, as a multiple of the footprint's width. */
const FEET_TO_HEIGHT = 4;

/** Where a body's torso is, and how tall the body is, as fractions of the mask's width and height. */
export interface Torso {
  /** Across the mask, 0–1. */
  x: number;
  /** Down the mask, 0–1. */
  y: number;
  /** The silhouette's height, 0–1. */
  height: number;
}

/**
 * Where a silhouette's torso is: a little over a third of the way down from its top, centred on the body at that
 * height, so outstretched arms there pull it only as far as they are wide.
 * @returns undefined for an empty mask
 */
export const torsoOf = (mask: Uint8Array, width: number, height: number): Torso | undefined => {
  const first = mask.indexOf(1);
  if (first === -1) return undefined;
  const top = Math.floor(first / width);
  const bottom = Math.floor(mask.lastIndexOf(1) / width);
  const row = Math.round(top + TORSO_DEPTH * (bottom - top));
  let sum = 0;
  let count = 0;
  for (let x = 0; x < width; x++)
    if (mask[row * width + x] === 1) {
      sum += x;
      count++;
    }
  return { x: (count > 0 ? sum / count : width / 2) / width, y: row / height, height: (bottom - top + 1) / height };
};

/** The ids of the floor areas under a floor position, space-separated, for an attachment's `data-on`. */
export const floorAreasAt = (position: Point | null, root: ParentNode): string =>
  position === null
    ? ""
    : Array.from(root.querySelectorAll<HTMLElement>(`[${FLOOR_AREA_ATTRIBUTE}][id]`))
        .filter((element) => {
          const area = parseFloorArea(element.getAttribute(FLOOR_AREA_ATTRIBUTE));
          return area !== undefined && isInRegion(position, area);
        })
        .map(({ id }) => id)
        .join(" ");

/** The templates each layer was cloned from, so a scene change, which brings other templates, rebuilds it. */
const clonedFrom = new WeakMap<Element, HTMLTemplateElement[]>();

/** A layer of one copy of each template's element, made to fill its host. */
const newLayer = (templates: HTMLTemplateElement[]): HTMLElement => {
  const layer = Object.assign(document.createElement("div"), { className: LAYER_CLASS });
  for (const template of templates) {
    const element = template.content.firstElementChild?.cloneNode(true);
    if (!(element instanceof HTMLElement)) continue;
    element.setAttribute(PLAYER_ATTACHMENT_ATTRIBUTE, template.getAttribute(PLAYER_ATTACHMENT_ATTRIBUTE) ?? "");
    layer.append(element);
  }
  clonedFrom.set(layer, templates);
  return layer;
};

/**
 * The host's layer of attachments, made or rebuilt as the templates change, or removed when there are none.
 * @returns the layer, if the shown scenes have any templates
 */
const layerIn = (host: HTMLElement, templates: HTMLTemplateElement[]): HTMLElement | undefined => {
  const existing = host.querySelector<HTMLElement>(`:scope > .${LAYER_CLASS}`);
  const before = existing === null ? undefined : clonedFrom.get(existing);
  const same = before?.length === templates.length && before.every((template, at) => template === templates[at]);
  if (same) return existing ?? undefined;
  existing?.remove();
  if (templates.length === 0) return undefined;
  const layer = newLayer(templates);
  host.append(layer);
  return layer;
};

/** Puts each attachment in a layer at a point, sized to a body's height, and says which floor areas it is over. */
const place = (layer: HTMLElement, at: { left: string; top: string; height: string }, on: string): void => {
  for (const element of Array.from(layer.children) as HTMLElement[]) {
    element.style.left = at.left;
    element.style.top = at.top;
    element.style.setProperty("--player-height", at.height);
    if (element.dataset.on !== on) element.dataset.on = on;
  }
};

/** A camera player, as attachments need them: their number, silhouette and floor position. */
export interface AttachedPlayer {
  /** Their number, as `.player-<number>` names their wrapper. */
  number: number;
  /** Their silhouette, `width` by `height`. */
  mask: Uint8Array;
  /** The mask's width, in pixels. */
  width: number;
  /** The mask's height, in pixels. */
  height: number;
  /** Where they stand on the floor, if seen. */
  position: Point | null;
}

/**
 * Gives each camera player the attachments the shown scenes' templates describe, at their torso, inside their wrapper,
 * so the attachments sort, mirror, move and spin away with them. Players without a wrapper yet get theirs next frame.
 * ponytail: drawn straight into the DOM each frame, as React would re-render the layout at the camera's frame rate.
 */
export const attachToPlayers = (viewport: HTMLElement, players: readonly AttachedPlayer[]): void => {
  const templates = Array.from(
    viewport.querySelectorAll<HTMLTemplateElement>(`template[${PLAYER_ATTACHMENT_ATTRIBUTE}]`),
  );
  for (const { number, mask, width, height, position } of players) {
    const wrapper = viewport.querySelector<HTMLElement>(`.playerWrapper.player-${number}`);
    const canvas = wrapper?.querySelector("canvas");
    if (!wrapper || !canvas) continue;
    const layer = layerIn(wrapper, templates);
    const torso = layer === undefined ? undefined : torsoOf(mask, width, height);
    if (!layer || !torso) continue;
    layer.style.transform = canvas.style.transform;
    layer.style.transformOrigin = canvas.style.transformOrigin;
    const percent = (fraction: number) => `${(100 * fraction).toFixed(2)}%`;
    place(
      layer,
      { left: percent(torso.x), top: percent(torso.y), height: percent(torso.height) },
      floorAreasAt(position, viewport),
    );
  }
};

/**
 * Gives the pointer's feet (`mouse-feet` mode) the attachments the shown scenes' templates describe, standing in for
 * a body about four footprints tall above them.
 */
export const attachToFeet = (viewport: HTMLElement, position: Point | null): void => {
  const avatar = viewport.querySelector<HTMLElement>(".mouse-feet-avatar");
  if (!avatar) return;
  const templates = Array.from(
    viewport.querySelectorAll<HTMLTemplateElement>(`template[${PLAYER_ATTACHMENT_ATTRIBUTE}]`),
  );
  const layer = layerIn(avatar, templates);
  if (!layer) return;
  const bodyPx = FEET_TO_HEIGHT * (parseFloat(avatar.style.getPropertyValue("--feet-width")) || 0);
  const height = `${bodyPx.toFixed(1)}px`;
  place(
    layer,
    { left: "0px", top: `${(-(1 - TORSO_DEPTH) * bodyPx).toFixed(1)}px`, height },
    floorAreasAt(position, viewport),
  );
};
