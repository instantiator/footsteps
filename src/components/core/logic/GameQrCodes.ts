import type { GameData } from "../../../entities/data/GameData";
import { codePattern } from "../../../vision/qr/QrGeometry";
import { allScenes, withResets } from "./GamePermissionUtils";

/** A trigger's `code`, if it is plain text rather than a pattern. */
const literal = (code: string | undefined): string[] =>
  code !== undefined && typeof codePattern(code) === "string" ? [code] : [];

/** The answers of challenges with a scene that submits codes as answers. */
const autoSubmitted = (gameData: GameData): string[] =>
  gameData.stages.flatMap(({ challenges }) =>
    challenges.flatMap(({ scenes, solution }) =>
      scenes.flatMap(withResets).some(({ qr }) => qr?.autoSubmit) ? solution.answers : [],
    ),
  );

/**
 * The codes a game expects players to hold up, to print: each scene's `qr.codes`, plain-text trigger `code`s, and the
 * answers of challenges that submit codes. Each once, trimmed, in the order first found.
 */
export const gameQrCodes = (gameData: GameData): string[] => {
  const fromScenes = allScenes(gameData).flatMap(({ qr, component }) => [
    ...(qr?.codes ?? []),
    ...(component.rules ?? []).flatMap(({ on }) => ("qr" in on ? literal(on.code) : [])),
  ]);
  const codes = [...fromScenes, ...autoSubmitted(gameData)].map((code) => code.trim()).filter(Boolean);
  return [...new Set(codes)];
};

/** Whether any scene reads QR codes: it starts scanning, a rule turns scanning on, or it expects codes. */
export const gameUsesQr = (gameData: GameData): boolean =>
  gameQrCodes(gameData).length > 0 ||
  allScenes(gameData).some(
    ({ qr, component }) =>
      qr?.enabled === true ||
      (component.rules ?? []).some((rule) => rule.do.some((action) => "qrScanning" in action && action.qrScanning)),
  );
