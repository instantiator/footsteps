import { useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import type { FloorView } from "../../camera/FloorGeometry";
import { useQrProjection } from "./QrProjection";
import type { SceneQr } from "./QrScanning";
import "./QrLayer.css";

/** How debug mode outlines codes, where the scene gives no style of its own. */
const DEBUG_OUTLINE: CSSProperties = { stroke: "lime", strokeWidth: 3, fill: "none" };

/** The codes read last, re-rendering as each scan gives new ones, while `enabled`. */
function useShownCodes(codesRef: RefObject<SceneQr[]>, enabled: boolean): SceneQr[] {
  const [codes, setCodes] = useState<SceneQr[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let frame = 0;
    const poll = () => {
      setCodes(codesRef.current);
      frame = requestAnimationFrame(poll);
    };
    poll();
    return () => cancelAnimationFrame(frame);
  }, [codesRef, enabled]);
  return enabled ? codes : [];
}

/** Props for {@link QrLayer}. */
interface QrLayerProps {
  /** The codes read last, in % of the scene box. */
  codesRef: RefObject<SceneQr[]>;
  /** The 2.5D scene's floor, which places the scene box, or none in a 2D scene. */
  floor: FloorView | undefined;
  /** How to outline each code; none, outside debug mode, draws no outlines. */
  outlineStyle: CSSProperties | undefined;
  debug?: boolean;
}

/**
 * Outlines each code the camera reads over the scene box, with `outlineStyle` (always in debug mode), and puts the
 * scene's `data-qr-position*` elements onto their codes.
 */
function QrLayerShown({ codesRef, floor, outlineStyle, debug }: QrLayerProps) {
  const layerRef = useRef<SVGSVGElement>(null);
  const style = outlineStyle ?? (debug === true ? DEBUG_OUTLINE : undefined);
  const codes = useShownCodes(codesRef, style !== undefined);
  useQrProjection(layerRef, codesRef, floor);
  return (
    <svg ref={layerRef} className="qrLayer" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {codes.map(({ id, text, corners }) => (
        <polygon
          key={id}
          className="qr-outline"
          data-qr-text={text}
          style={style}
          points={corners.map(({ x, y }) => `${x},${y}`).join(" ")}
        />
      ))}
    </svg>
  );
}

/** When the QR layer draws: while its scene shows, and reads codes with the camera. */
interface QrLayerShowing {
  shown: boolean;
  scanning: boolean;
  camera: boolean;
}

/** The codes' outlines and the elements on them, while the scene shows and reads codes with the camera. */
export default function QrLayer({ shown, scanning, camera, ...props }: QrLayerProps & QrLayerShowing) {
  return shown && scanning && camera ? <QrLayerShown {...props} /> : null;
}
