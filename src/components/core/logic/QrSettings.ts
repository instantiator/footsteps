import type { CSSProperties } from "react";
import type { GameQrData } from "../../../entities/data/scenes/GameQrData";
import type { GameSession } from "../../../entities/state/GameState";
import type { GameChallengeId } from "../../../entities/data/GameChallengeData";
import type { GameStageId } from "../../../entities/data/GameStageData";
import { isDefined } from "../../../util/ObjectUtils";
import type { GameSceneRenderData, LayeredGameSceneRenderData } from "./RenderDataUtils";

/** How long a code may go unseen before it is gone, unless a scene says otherwise. */
const DEFAULT_QR_HOLD_MS = 1000;

/** A challenge QR codes' texts answer. */
interface QrAnswered {
  /** Its stage. */
  stageId: GameStageId;
  /** The challenge. */
  challengeId: GameChallengeId;
}

/** How the scenes shown read QR codes. */
export interface ResolvedQr {
  /** Whether any shown scene reads codes now. */
  scanning: boolean;
  /** The outline drawn round each code, if any. */
  outlineStyle: CSSProperties | undefined;
  /** How long a code may go unseen before it is gone, in milliseconds. */
  holdMs: number;
  /** The challenges each code's text is submitted to as an answer. */
  autoSubmit: QrAnswered[];
}

/** Whether a scene reads codes now: as its `qrScanning` action last set it this run, else as it starts. */
const scansNow = ({ scope, run, qr }: GameSceneRenderData, overrides: GameSession["qrScanning"]): boolean => {
  const override = overrides[scope];
  return override?.run === run ? override.on : qr?.enabled === true;
};

/**
 * Resolves how the scenes shown read QR codes: scanning while any of them does, with each setting taken from the
 * narrowest scene that has it (a challenge over the stage scene over the overview).
 */
export const resolveQr = (renderData: LayeredGameSceneRenderData, overrides: GameSession["qrScanning"]): ResolvedQr => {
  const challenges = renderData.challengesRenderData ?? [];
  const scenes = [renderData.overviewRenderData, renderData.stageRenderData, ...challenges].filter(isDefined);
  const merged = (from: GameSceneRenderData[]) => from.reduce<GameQrData>((all, { qr }) => ({ ...all, ...qr }), {});
  const settings = merged(scenes);
  const broader = merged(scenes.filter((scene) => !challenges.includes(scene)));
  return {
    scanning: scenes.some((scene) => scansNow(scene, overrides)),
    outlineStyle: settings.outlineStyle,
    holdMs: settings.holdMs ?? DEFAULT_QR_HOLD_MS,
    autoSubmit: challenges
      .filter(({ qr }) => (qr?.autoSubmit ?? broader.autoSubmit) === true)
      .flatMap(({ stageId, challengeId }) => (stageId && challengeId ? [{ stageId, challengeId }] : [])),
  };
};
