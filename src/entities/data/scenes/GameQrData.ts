import type { CSSProperties } from "react";
import type { GameActionBase } from "./GameSceneData";

/** How a scene reads QR codes held up to the camera. Needs the camera: without one, nothing is read. */
export interface GameQrData {
  /** Whether codes are read when the scene starts; the `qrScanning` action changes it while it shows. Defaults to false. */
  enabled?: boolean;
  /** Draws an outline round each code read, with this style (eg. `stroke`, `fill`); none is drawn without it. */
  outlineStyle?: CSSProperties;
  /**
   * Challenge scenes only: submits each code's text as an answer as it appears, as the `answer` action does. Wrong
   * answers are ignored. Defaults to false.
   */
  autoSubmit?: boolean;
  /**
   * How long a code may go unseen, in milliseconds, before it is gone. Until then it keeps its last place, so a hand
   * passing in front doesn't lose it. Defaults to 1000.
   *
   * @minimum 0
   */
  holdMs?: number;
  /**
   * The codes the scene expects, printed for the game from its landing page. Answers to `autoSubmit` challenges, and
   * trigger `code`s that aren't patterns, are printed without being listed here; codes only a template names (eg.
   * `data-qr-position-match`) must be.
   */
  codes?: string[];
}

/** Turns reading QR codes on or off in this scene, until it next starts. */
export interface GameQrScanningAction extends GameActionBase {
  /** Whether to read codes. */
  qrScanning: boolean;
}

/** A QR code's text matching a `code` setting: the exact text, or a regular expression written `/pattern/flags`. */
export type GameQrCode = string;

/**
 * A QR code appearing, disappearing, covering an element or coming near one, or stopping. Fires once per code each
 * time it becomes true; `obscure` and `near` fire again only after they stop being true, which `reveal` and `leave`
 * fire on.
 */
export interface GameQrTrigger {
  /**
   * `appear`: a code is read. `disappear`: a code has been gone (unseen for the scene's `holdMs`). `obscure`: a code
   * covers part of an element. `near`: a code comes within `within` of an element. `reveal`: a code that covered an
   * element no longer does (or has gone). `leave`: a code that was near an element no longer is (or has gone).
   */
  qr: "appear" | "disappear" | "obscure" | "near" | "reveal" | "leave";
  /** Only codes with this text, or matching `/pattern/flags`. Defaults to any code. */
  code?: GameQrCode;
  /**
   * Fires only once it has been true this many milliseconds without a break: seen, gone, covering or near; or, for
   * `reveal` and `leave`, no longer covering or near.
   *
   * @minimum 0
   */
  forMs?: number;
  /** `obscure`, `near`, `reveal` and `leave`, which need it: CSS selector for the elements. */
  target?: string;
  /**
   * `obscure` and `reveal` only: the fraction of the element the code must cover (0–1). Defaults to any part of it.
   *
   * @minimum 0
   * @maximum 1
   */
  threshold?: number;
  /**
   * `near` and `leave` only, which need it: how close counts as near. The distance from the element's centre to the closest part
   * of the code, as a % of the scene's width.
   *
   * @minimum 0
   */
  within?: number;
  /**
   * `obscure` and `near` only: the code must also stay still (see the `qrStillWithin` setting) throughout `forMs`.
   * Defaults to false.
   */
  still?: boolean;
}
