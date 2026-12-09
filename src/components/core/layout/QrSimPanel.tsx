import { useEffect, useRef, useState, type FormEvent, type RefObject } from "react";
import { lastPointer } from "../../../util/PointerPosition";
import type { Point } from "../../../vision/VisionTypes";
import type { SceneQr } from "./QrScanning";

/** A typed code's width, in % of the scene's width. */
// ponytail: a fixed size and upright; give it a size setting if a game needs codes nearer or further.
const SIZE = 10;

/** The scene's centre, where a code goes when there's no player to put it on. */
const CENTRE: Point = { x: 50, y: 50 };

/** Props for {@link QrSimPanel}. */
interface QrSimPanelProps {
  /** The layer over the scene box, to place codes in its %. */
  layerRef: RefObject<Element | null>;
  /** The codes typed so far. */
  codes: SceneQr[];
  /** Given the codes after one is placed, moved or removed. */
  onChange: (codes: SceneQr[]) => void;
  /** Player 1's place, in % of the scene box, where the camera follows players; else the pointer is the player. */
  playerAt: (() => Point | undefined) | undefined;
}

/** An upright square code centred at a point, in % of a box of the given width over height. */
const squareAt = ({ x, y }: Point, aspect: number): SceneQr["corners"] => {
  const [w, h] = [SIZE / 2, (SIZE / 2) * aspect];
  return [
    { x: x - w, y: y - h },
    { x: x + w, y: y - h },
    { x: x + w, y: y + h },
    { x: x - w, y: y + h },
  ];
};

/** Where the pointer is, in % of the element's box, if it is over the page. */
const pointerIn = (element: Element | null): Point | undefined => {
  const pointer = lastPointer();
  const box = element?.getBoundingClientRect();
  if (!pointer || !box || box.width === 0 || box.height === 0) return undefined;
  return { x: (100 * (pointer.x - box.left)) / box.width, y: (100 * (pointer.y - box.top)) / box.height };
};

/** The text typed in the form, trimmed, emptying its field. */
const takeText = (form: HTMLFormElement): string => {
  const input = form.elements.namedItem("qr-sim-text");
  if (!(input instanceof HTMLInputElement)) return "";
  const text = input.value.trim();
  input.value = "";
  return text;
};

/** Whether a key press should open the panel: Q, typed on the page itself rather than into a field. */
const opens = (event: KeyboardEvent): boolean =>
  event.key.toLowerCase() === "q" &&
  event.target === document.body &&
  !event.repeat &&
  !event.ctrlKey &&
  !event.metaKey &&
  !event.altKey;

/** Whether the panel is open: Q opens it, focusing its field to type into. */
function useOpensOnQ() {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!opens(event)) return;
      event.preventDefault();
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);
  return { open, setOpen, inputRef };
}

/**
 * Q opens a panel to type a code's text, as if holding it up: it appears at the player (or the pointer), or moves
 * there if it is already shown, until removed. For testing, and for playing without a camera.
 */
export default function QrSimPanel({ layerRef, codes, onChange, playerAt }: QrSimPanelProps) {
  const { open, setOpen, inputRef } = useOpensOnQ();
  const nextId = useRef(-1);
  if (!open) return null;

  const place = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = takeText(event.currentTarget);
    if (!text) return;
    const box = layerRef.current?.getBoundingClientRect();
    const aspect = box && box.height > 0 ? box.width / box.height : 1;
    const at = (playerAt ? playerAt() : pointerIn(layerRef.current)) ?? CENTRE;
    const id = codes.find((code) => code.text === text)?.id ?? nextId.current--;
    onChange([...codes.filter((code) => code.id !== id), { id, text, corners: squareAt(at, aspect) }]);
  };

  return (
    <form className="qr-sim-panel" aria-label="Type a QR code" onSubmit={place}>
      <label>
        Code{" "}
        <input
          ref={inputRef}
          name="qr-sim-text"
          autoComplete="off"
          onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
        />
      </label>
      <button type="submit">Show</button>
      <button type="button" onClick={() => setOpen(false)}>
        Close
      </button>
      {codes.length > 0 && (
        <ul aria-label="Typed codes">
          {codes.map(({ id, text }) => (
            <li key={id}>
              {text}{" "}
              <button
                type="button"
                aria-label={`Remove ${text}`}
                onClick={() => onChange(codes.filter((c) => c.id !== id))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
