import type { GameQrTrigger } from "../../../entities/data/scenes/GameQrData";
import { isDefined } from "../../../util/ObjectUtils";
import { codePattern } from "../../../vision/qr/QrGeometry";

/** The QR trigger kinds that watch elements. */
const ELEMENT_KINDS: readonly string[] = ["obscure", "near", "reveal", "leave"];

/** The kinds measured by how much of an element a code covers. */
const COVER_KINDS: readonly string[] = ["obscure", "reveal"];

/** The kinds measured by how near a code is to an element. */
const NEAR_KINDS: readonly string[] = ["near", "leave"];

/** Why a QR trigger's kind is unknown, or its target doesn't fit it, as [problem, setting], or undefined if fine. */
const targetProblem = ({ qr: kind, target }: GameQrTrigger): [string, string] | undefined => {
  const watchesElements = ELEMENT_KINDS.includes(kind);
  if (!["appear", "disappear", ...ELEMENT_KINDS].includes(kind)) return [`there is no QR trigger "${kind}"`, "qr"];
  if (watchesElements === isDefined(target)) return undefined;
  return [`${watchesElements ? "needs" : "can't have"} a target`, "target"];
};

/** Why a QR trigger has settings its kind doesn't, or lacks one it needs, as [problem, setting], or undefined if not. */
const settingProblem = ({ qr: kind, within, threshold, still }: GameQrTrigger): [string, string] | undefined => {
  const near = NEAR_KINDS.includes(kind);
  if (near && !isDefined(within)) return ["needs within", "within"];
  if (!near && isDefined(within)) return ["only near and leave can have within", "within"];
  if (!COVER_KINDS.includes(kind) && isDefined(threshold)) {
    return ["only obscure and reveal can have a threshold", "threshold"];
  }
  if (!["obscure", "near"].includes(kind) && isDefined(still)) return ["only obscure and near can be still", "still"];
  return undefined;
};

/** Why a QR trigger's numbers are out of range, as [problem, setting], or undefined if they aren't. */
const rangeProblem = ({ forMs, within, threshold }: GameQrTrigger): [string, string] | undefined => {
  if ((forMs ?? 0) < 0) return ["a duration can't be negative", "forMs"];
  if ((within ?? 0) < 0) return ["a distance can't be negative", "within"];
  if (isDefined(threshold) && (threshold < 0 || threshold > 1)) return ["must be between 0 and 1", "threshold"];
  return undefined;
};

/**
 * Checks a QR trigger's settings fit its kind, and its `code` pattern compiles.
 * @throws naming the setting under `where` that is wrong
 */
export const checkQrTrigger = (trigger: GameQrTrigger, where: string): void => {
  const problem = targetProblem(trigger) ?? settingProblem(trigger) ?? rangeProblem(trigger);
  if (problem) throw new Error(`${where}.${problem[1]}: ${trigger.qr} ${problem[0]}`);
  if (!isDefined(trigger.code)) return;
  try {
    codePattern(trigger.code);
  } catch (error) {
    throw new Error(`${where}.code: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
};
