/**
 * Where a standing floor item's corners go on screen, so it is drawn in the floor's perspective: upright on the floor,
 * facing its front edge, or turned about its upright axis (camera session 2, G12). The item's box is then drawn onto
 * the quad with a `matrix3d`, as floor surfaces are.
 *
 * `ponytail:` not 3D: the item is a flat card, raised straight up the screen, so a floor seen steeply from above
 * shows it no shorter at the top. Real 3D objects are prompt 997.
 */
import type { Quad } from "./FloorSurfaces";
import { floorToViewport, rowLength, type FloorView, type MaskSize } from "./FloorGeometry";
import type { FloorSize } from "./FloorSize";
import type { Point } from "../../vision/VisionTypes";

/** A standing item, as placement sees it. */
export interface UprightItem {
  /** Its box's size, as laid out, which is its size at the front of the floor, in pixels. */
  box: MaskSize;
  /** The point on it that stands on its floor spot, from its box's top left, in pixels. */
  anchor: Point;
  /** Its floor spot, in floor units. */
  floor: Point;
  /** How high its anchor sits above the floor, in floor x units. */
  height: number;
  /**
   * How far it is turned about its upright axis, in degrees: 0 faces the floor's front, 90 its left edge, and -90 its
   * right edge (clockwise, seen from above with the floor's front nearest).
   */
  rotate: number;
  /** How large it is drawn, compared with its box. */
  scale: number;
}

/**
 * The item's four corners in the viewport, in pixels: its box's top left, top right, bottom right and bottom left, as
 * {@link Quad}'s back left, back right, front right and front left. Each corner along its width is found on the floor,
 * turned in metres (floor x and y units differ), then raised by its height there.
 * @param floorSize the floor's real size, so a turn keeps the item's real proportions
 */
export const uprightQuad = (
  view: FloorView,
  viewport: MaskSize,
  { box, anchor, floor, height, rotate, scale }: UprightItem,
  floorSize: FloorSize,
): Quad => {
  // Floor x units per pixel of the box, as the box is its size at the floor's front
  const unit = (100 / rowLength(view, viewport, 100)) * scale;
  const radians = (rotate * Math.PI) / 180;
  const along = { x: Math.cos(radians), y: (Math.sin(radians) * floorSize.width) / floorSize.depth };
  const corner = (x: number, y: number): Point => {
    const across = (x - anchor.x) * unit;
    const base = { x: floor.x + across * along.x, y: floor.y + across * along.y };
    const rise = (((anchor.y - y) * unit + height) / 100) * rowLength(view, viewport, base.y);
    const spot = floorToViewport(view, base);
    return { x: spot.x * viewport.width, y: spot.y * viewport.height - rise };
  };
  return {
    backLeft: corner(0, 0),
    backRight: corner(box.width, 0),
    frontRight: corner(box.width, box.height),
    frontLeft: corner(0, box.height),
  };
};
