import * as bodyPix from "@tensorflow-models/body-pix";
import * as tf from "@tensorflow/tfjs";
import type { AppConfig } from "../../config/AppConfig";
import { FootstepsVisionModelImplementation } from "../FootstepsVisionModelImplementation";
import {
  noKeyPoints,
  type FrameRect,
  sourceSize,
  type KeyPoints,
  type VisionFrame,
  type VisionPerson,
  type VisionSource,
} from "../VisionTypes";
import { edgeOf, handsOf, type HandPixel } from "../HandClumps";
import { keepMainBody } from "../MaskComponents";
import { selectTfBackend } from "./TfBackend";

/** BodyPix's part ids (see its `PART_CHANNELS`) for the parts we find key points from. */
const PART_IDS = { leftFace: 0, rightFace: 1, leftHand: 10, rightHand: 11, leftFoot: 22, rightFoot: 23 } as const;

/** A hand or foot's radius, as a fraction of the head's width. */
const PART_RADIUS_PER_HEAD_WIDTH = 0.4;

/** A hand or foot's radius when there is no head to measure, as a fraction of the frame height. */
const FALLBACK_RADIUS_PER_HEIGHT = 0.03;

/** The least distance between two hands' centres, in hand radii; any closer, their pixels are one hand. */
const HANDS_MIN_GAP_PER_RADIUS = 3;

/** Running totals for the centroid of one part's pixels. */
interface Centroid {
  x: number;
  y: number;
  count: number;
}

/** The extent of the face pixels. */
interface Extent {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/** A centroid's mean, or null if it has no pixels. */
const meanOf = ({ x, y, count }: Centroid): KeyPoints["leftHand"] =>
  count === 0 ? null : { x: Math.round(x / count), y: Math.round(y / count) };

/**
 * Turns one BodyPix part segmentation into a person: a silhouette, and key points from the part pixels.
 *
 * One pass over the pixels builds the mask, the hand and foot centroids, and the face's extent.
 * @param shown the part of the frame shown on screen, if not all of it: a hand on its edge is dropped
 */
export const personFromParts = (
  id: number,
  { data, width, height }: bodyPix.PartSegmentation,
  shown?: FrameRect,
): VisionPerson => {
  const mask = new Uint8Array(width * height);
  const centroids = {
    leftFoot: { x: 0, y: 0, count: 0 },
    rightFoot: { x: 0, y: 0, count: 0 },
  };
  const hands: HandPixel[] = [];
  const byPart: Partial<Record<number, Centroid>> = {
    [PART_IDS.leftFoot]: centroids.leftFoot,
    [PART_IDS.rightFoot]: centroids.rightFoot,
  };
  const face: Extent = { minX: width, maxX: -1, minY: height, maxY: -1 };

  for (let i = 0; i < data.length; i++) {
    const part = data[i];
    if (part < 0) continue; // background
    mask[i] = 1;
    const x = i % width;
    const y = (i - x) / width;
    const centroid = byPart[part];
    if (part === PART_IDS.leftHand || part === PART_IDS.rightHand) {
      hands.push({ x, y, left: part === PART_IDS.leftHand });
    } else if (centroid) {
      centroid.x += x;
      centroid.y += y;
      centroid.count++;
    } else if (part === PART_IDS.leftFace || part === PART_IDS.rightFace) {
      face.minX = Math.min(face.minX, x);
      face.maxX = Math.max(face.maxX, x);
      face.minY = Math.min(face.minY, y);
      face.maxY = Math.max(face.maxY, y);
    }
  }

  const keyPoints: KeyPoints = {
    ...noKeyPoints(),
    leftFoot: meanOf(centroids.leftFoot),
    rightFoot: meanOf(centroids.rightFoot),
  };
  let scale = FALLBACK_RADIUS_PER_HEIGHT * height;
  if (face.maxX >= 0) {
    const midX = Math.round((face.minX + face.maxX) / 2);
    const midY = Math.round((face.minY + face.maxY) / 2);
    // The person faces the camera, so their own left is the image's right
    keyPoints.headTop = { x: midX, y: face.minY };
    keyPoints.headBottom = { x: midX, y: face.maxY };
    keyPoints.headLeft = { x: face.maxX, y: midY };
    keyPoints.headRight = { x: face.minX, y: midY };
    scale = PART_RADIUS_PER_HEAD_WIDTH * (face.maxX - face.minX + 1);
  }
  Object.assign(keyPoints, handsOf(hands, HANDS_MIN_GAP_PER_RADIUS * scale, edgeOf(width, height, shown)));
  return { id, mask, keyPoints, scale };
};

/** Where the default model is bundled with the app (`scripts/fetch-models.sh`), under its base URL. */
const BUNDLED_MODEL_PATH = "models/bodypix/mobilenet/quant2/075/model-stride16.json";

/**
 * The bundled copy of the model these settings ask for, so camera mode needs nothing from Google's storage; only the
 * default (MobileNetV1 0.75, stride 16, 2-byte weights) is bundled.
 * @param base the app's base URL
 * @param page the page's (or worker's) address, which the model's is resolved against
 * @returns undefined for other settings, which BodyPix loads from Google's storage
 */
export const bundledModelUrl = (
  settings: { architecture: string; outputStride: number; multiplier: number; quantBytes: number },
  base: string,
  page: string,
): string | undefined => {
  const { architecture, outputStride, multiplier, quantBytes } = settings;
  const bundled = architecture === "MobileNetV1" && outputStride === 16 && multiplier === 0.75 && quantBytes === 2;
  return bundled ? new URL(`${base}${BUNDLED_MODEL_PATH}`, page).href : undefined;
};

/** BodyPix on tfjs: segments each person into body parts, from which we take the silhouette and key points. */
export class BodyPixModel extends FootstepsVisionModelImplementation {
  private readonly config: AppConfig;
  private net: bodyPix.BodyPix | null = null;

  /** @param config the BodyPix settings, and how many people to look for */
  constructor(config: AppConfig) {
    super();
    this.config = config;
  }

  async load(): Promise<void> {
    await selectTfBackend(this.config.visionBackend);
    const { bodypixArchitecture: architecture, bodypixOutputStride, bodypixQuantBytes: quantBytes } = this.config;
    // ResNet50 only has strides 16 and 32, and only a multiplier of 1; MobileNetV1 only has strides 8 and 16
    const unsupported = architecture === "ResNet50" ? 8 : 32;
    const outputStride = bodypixOutputStride === unsupported ? 16 : bodypixOutputStride;
    const multiplier: 1 | 0.75 = architecture === "ResNet50" ? 1 : 0.75;
    const settings = { architecture, outputStride, multiplier, quantBytes };
    const modelUrl = bundledModelUrl(settings, import.meta.env.BASE_URL, globalThis.location.href);
    this.net = await bodyPix.load({ ...settings, ...(modelUrl !== undefined && { modelUrl }) });
  }

  /** A person from their segmentation, without the stray patches, which are noted for the debug view. */
  private personOf(id: number, segmentation: bodyPix.PartSegmentation, shown?: FrameRect): VisionPerson {
    const { visionBlobMinShare: minShare, visionBlobMaxGap: maxGap } = this.config;
    const { parts, strays } = keepMainBody(segmentation.data, segmentation.width, { minShare, maxGap });
    const person = personFromParts(id, { ...segmentation, data: parts }, shown);
    return strays ? { ...person, strays } : person;
  }

  async detect(source: VisionSource, timestamp: number, shown?: FrameRect): Promise<VisionFrame> {
    if (!this.net) throw new Error("BodyPix is not loaded");
    // BodyPix reads a video directly; a bitmap (from a worker) goes in as a tensor
    const isVideo = "videoWidth" in source;
    const input = isVideo ? source : tf.browser.fromPixels(source);
    try {
      const segmentations = await this.net.segmentMultiPersonParts(input, {
        internalResolution: this.config.bodypixInternalResolution,
        segmentationThreshold: this.config.bodypixThreshold,
        maxDetections: this.config.visionMaxPeople,
        refineSteps: this.config.bodypixRefineSteps,
      });
      const people = segmentations.map((segmentation, id) => this.personOf(id, segmentation, shown));
      return { ...sourceSize(source), timestamp, people };
    } finally {
      if (input instanceof tf.Tensor) input.dispose();
    }
  }

  dispose(): void {
    this.net?.dispose();
    this.net = null;
  }
}
