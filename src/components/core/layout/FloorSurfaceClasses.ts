/**
 * The names that make an element a floor surface. This module imports nothing, so the resource validator can read it.
 */

/**
 * The surface classes, in the order they paint, back to front, with floor areas between the backgrounds and walls. The
 * screen foreground paints last, in front of everything in its layer.
 */
export const SURFACE_CLASSES = [
  "screen-background",
  "horizon-background",
  "floor-background",
  "rear-background",
  "left-background",
  "right-background",
  "rear-wall",
  "left-wall",
  "right-wall",
  "front-wall",
  "screen-foreground",
] as const;

/** An attribute that sets how far one end of an upright surface reaches. */
export interface ExtentAttribute {
  /** The attribute's name. */
  attribute: string;
  /** The words it takes besides a number of floor units. */
  keywords: readonly string[];
}

/**
 * The attributes that set how far an upright surface's ends reach, and the keywords each takes besides a number of floor
 * units: a side surface's back and front, and a rear or front surface's left and right.
 */
export const EXTENT_ATTRIBUTES: Record<"rear" | "front" | "left" | "right", ExtentAttribute> = {
  rear: { attribute: "data-extent-rear", keywords: ["horizon", "rear-wall"] },
  front: { attribute: "data-extent-front", keywords: ["fill"] },
  left: { attribute: "data-extent-left", keywords: ["left-wall", "fill"] },
  right: { attribute: "data-extent-right", keywords: ["right-wall", "fill"] },
};

/** The attribute that lays an element on a rectangle of the floor. */
export const FLOOR_AREA_ATTRIBUTE = "data-floor-area";
