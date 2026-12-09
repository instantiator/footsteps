import { useEffect, type RefObject } from "react";
import { sceneBoxOf, WHOLE_SCREEN, type FloorView } from "../../camera/FloorGeometry";
import { matrix3dFor } from "../../camera/FloorSurfaces";
import { cornersOf, matchesCode } from "../../../vision/qr/QrGeometry";
import { frameIn } from "./FloorPlacement";
import { setStyle } from "./FloorSurfacePlacement";
import type { SceneQr } from "./QrScanning";

/** Elements a template puts on a code. */
export const QR_PLACED_SELECTOR = "[data-qr-position], [data-qr-position-match], [data-qr-position-index]";

/** The properties placing an element on a code sets, which it takes off again when it stops. */
export const QR_PROPERTIES = ["transform-origin", "transform", "visibility"];

/**
 * The code each element sits on, by its data attributes: `data-qr-position-match` the first whose text matches;
 * `data-qr-position-index` the one at that place in order of appearance, counting back from the last if negative;
 * otherwise (`data-qr-position="any"`) the one it sat on before if still there, else the first no other such element
 * has, so they share none.
 * @param held the id of the code each element sat on before
 */
export const assignCodes = (
  wants: DOMStringMap[],
  codes: SceneQr[],
  held: (number | undefined)[],
): (SceneQr | undefined)[] => {
  const isAny = ({ qrPositionMatch, qrPositionIndex }: DOMStringMap) =>
    qrPositionMatch === undefined && qrPositionIndex === undefined;
  const kept = wants.map((want, i) => (isAny(want) ? codes.find(({ id }) => id === held[i]) : undefined));
  const claimed = new Set(kept.flatMap((code) => (code ? [code.id] : [])));
  return wants.map((want, i) => {
    if (want.qrPositionMatch !== undefined) return codes.find(({ text }) => matchesCode(text, want.qrPositionMatch));
    if (want.qrPositionIndex !== undefined) return codes.at(Number(want.qrPositionIndex));
    const code = kept[i] ?? codes.find(({ id }) => !claimed.has(id));
    if (code) claimed.add(code.id);
    return code;
  });
};

/** The scene box in the viewport's pixels. */
interface PixelBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Draws an element onto its code with a `matrix3d` from its top left, upright by screen position if it has
 * `data-qr-orientation-fix="true"`; with no code it is hidden. `data-qr-visible` says which, for the game's styles.
 */
const placeOnCode = (element: HTMLElement, code: SceneQr | undefined, viewport: HTMLElement, box: PixelBox) => {
  const size = { width: element.offsetWidth, height: element.offsetHeight };
  let matrix: string | undefined;
  if (code && size.width > 0 && size.height > 0) {
    const { at } = frameIn(element, viewport);
    const [backLeft, backRight, frontRight, frontLeft] = cornersOf(
      code.corners,
      element.dataset.qrOrientationFix === "true",
    ).map(({ x, y }) => ({ x: box.left + (x / 100) * box.width - at.x, y: box.top + (y / 100) * box.height - at.y }));
    matrix = matrix3dFor(size, { backLeft, backRight, frontRight, frontLeft });
  }
  setStyle(element, "transform-origin", "0 0");
  setStyle(element, "visibility", matrix ? "visible" : "hidden");
  if (matrix) setStyle(element, "transform", matrix);
  element.toggleAttribute("data-qr-visible", matrix !== undefined);
};

/**
 * Every animation frame, puts each element with a `data-qr-position*` attribute in the viewport onto its code.
 * `ponytail:` checks every such element every frame, as floor placement does.
 */
export function useQrProjection(
  layerRef: RefObject<Element | null>,
  codesRef: RefObject<SceneQr[]>,
  floor: FloorView | undefined,
) {
  useEffect(() => {
    const viewport = layerRef.current?.closest<HTMLElement>(".gameViewport");
    if (!viewport) return;
    const held = new WeakMap<Element, number>();
    const placed = new Set<HTMLElement>();
    let frame = 0;
    const place = () => {
      const elements = Array.from(viewport.querySelectorAll<HTMLElement>(QR_PLACED_SELECTOR));
      const codes = assignCodes(
        elements.map(({ dataset }) => dataset),
        codesRef.current,
        elements.map((element) => held.get(element)),
      );
      const { left, top, right, bottom } = floor ? sceneBoxOf(floor) : WHOLE_SCREEN;
      const [width, height] = [viewport.clientWidth, viewport.clientHeight];
      const box = {
        left: left * width,
        top: top * height,
        width: (right - left) * width,
        height: (bottom - top) * height,
      };
      elements.forEach((element, i) => {
        placed.add(element);
        placeOnCode(element, codes[i], viewport, box);
        const id = codes[i]?.id;
        if (id === undefined) held.delete(element);
        else held.set(element, id);
      });
      frame = requestAnimationFrame(place);
    };
    place();
    return () => {
      cancelAnimationFrame(frame);
      placed.forEach((element) => {
        QR_PROPERTIES.forEach((property) => element.style.removeProperty(property));
        element.removeAttribute("data-qr-visible");
      });
    };
  }, [layerRef, codesRef, floor]);
}
