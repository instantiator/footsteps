import _ from "lodash";
import { useCallback, useRef, type Dispatch, type SetStateAction } from "react";
import useAppConfig from "../../providers/AppConfigHook";
import { NO_QR, type GameState, type PublishedQr } from "../../entities/state/GameState";
import { screenCorners, toCsv } from "../../vision/qr/QrGeometry";
import type { Point } from "../../vision/VisionTypes";
import type { SceneQr } from "./layout/QrScanning";
import type { ResolvedQr } from "./logic/QrSettings";
import { applyAnswer } from "./logic/RuleActions";

/** A point rounded to a tenth of a %, so small jitters don't re-render the game. */
const rounded = ({ x, y }: Point): Point => ({ x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });

/** The codes as rules and templates see them. */
export const publishedQr = (codes: SceneQr[]): PublishedQr => {
  const corners = codes.map((code) => code.corners.map(rounded));
  return {
    count: codes.length,
    texts: codes.map(({ text }) => text),
    csv: toCsv(codes.map(({ text }) => text)),
    corners,
    screenCorners: corners.map(([a, b, c, d]) => screenCorners([a, b, c, d])),
  };
};

/** Takes the codes the camera reads: the codes now, when, and the challenges their texts answer. */
export type OnQrCodes = (codes: SceneQr[], now: number, autoSubmit: ResolvedQr["autoSubmit"]) => void;

/**
 * Gives rules and templates the QR codes the camera reads (`game.qr`): at once as codes come and go, and at most
 * `qrUpdatesPerSecond` a second while they move. Each code that appears is submitted as an answer to `autoSubmit`'s
 * challenges.
 */
export function useQrCodes(setGameState: Dispatch<SetStateAction<GameState>>): OnQrCodes {
  const { qrUpdatesPerSecond } = useAppConfig();
  const last = useRef({ ids: "", at: -Infinity, published: NO_QR });
  const seen = useRef(new Set<number>());
  return useCallback<OnQrCodes>(
    (codes, now, autoSubmit) => {
      const appeared = codes.filter(({ id }) => !seen.current.has(id));
      seen.current = new Set(codes.map(({ id }) => id));
      const ids = codes.map(({ id }) => id).join();
      const due = ids !== last.current.ids || now - last.current.at >= 1000 / qrUpdatesPerSecond;
      const published = due ? publishedQr(codes) : last.current.published;
      const changed = published !== last.current.published && !_.isEqual(published, last.current.published);
      if (changed) last.current = { ids, at: now, published };
      const answers = autoSubmit.length > 0 ? appeared.map(({ text }) => text) : [];
      if (!changed && answers.length === 0) return;
      setGameState((state) => {
        const next = changed ? { ...state, session: { ...state.session, qr: published } } : state;
        return answers.reduce(
          (answered, text) => autoSubmit.reduce((s, at) => applyAnswer(s, at, text), answered),
          next,
        );
      });
    },
    [setGameState, qrUpdatesPerSecond],
  );
}
