import type { Point } from "../VisionTypes";

/** A code's four corners in the code's own orientation: top left, top right, bottom right, bottom left. */
export type QrCorners = [Point, Point, Point, Point];

/** One code the reader found in a frame. */
export interface QrDetection {
  /** The code's text. */
  text: string;
  /** Its corners, in the frame's pixels. */
  corners: QrCorners;
}

/** Asks the worker to read the codes in one frame. */
export interface QrScanRequest {
  /** The frame, transferred to the worker, which closes it. */
  bitmap: ImageBitmap;
}

/** The codes read in one frame. */
interface QrCodesResponse {
  /** The kind of response. */
  type: "codes";
  /** Every code found, in the reader's order. */
  codes: QrDetection[];
  /** The frame's size, in pixels. */
  width: number;
  /** The frame's size, in pixels. */
  height: number;
  /** How long reading took, in milliseconds. */
  ms: number;
}

/** Reading the frame failed. */
interface QrErrorResponse {
  /** The kind of response. */
  type: "error";
  /** What went wrong. */
  message: string;
}

/** What the QR worker answers. */
export type QrScanResponse = QrCodesResponse | QrErrorResponse;

/** The codes read in one frame, as the page gets them. */
export type QrScan = Omit<QrCodesResponse, "type">;
