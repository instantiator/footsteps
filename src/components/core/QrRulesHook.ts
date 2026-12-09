import _ from "lodash";
import { useCallback, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import useAppConfig from "../../providers/AppConfigHook";
import { isDefined } from "../../util/ObjectUtils";
import { NO_QR, type GameState, type PublishedQr, type SceneScope } from "../../entities/state/GameState";
import { SCENE_BOX_SELECTOR } from "../camera/PlayerPosition";
import { sceneRect } from "./effects/EffectTargets";
import { sceneRun } from "./logic/GameStateUtils";
import { getShownScenes } from "./logic/RenderDataUtils";
import type { fireRules } from "./logic/GameRuleUtils";
import { QrMonitor, type QrElement, type QrFiring, type QrWatch } from "./logic/QrMonitor";
import { sceneRoots } from "./logic/TemplateUtils";
import { screenCorners, toCsv } from "../../vision/qr/QrGeometry";
import type { Point } from "../../vision/VisionTypes";
import type { SceneQr } from "./layout/QrScanning";
import type { ResolvedQr } from "./logic/QrSettings";
import { applyAnswer, NO_EVENT } from "./logic/RuleActions";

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

/** Fires a scene's rules, picking the event for each. */
type FireRules = (scope: SceneScope, pick: Parameters<typeof fireRules>[3]) => void;

/** What QR rules fire with: the game as it is now, and how to fire a scene's rules. */
export interface QrRuleFiring {
  /** The game as it is now. */
  stateRef: RefObject<GameState>;
  /** Fires a scene's rules. */
  fire: FireRules;
}

/** The elements of a scene a selector matches, in % of the scene box. */
const elementsOf = (scope: SceneScope, selector: string | undefined): QrElement[] =>
  isDefined(selector)
    ? sceneRoots(scope)
        .flatMap((root) => Array.from(root.querySelectorAll(selector)))
        .map((element, index) => {
          const box = sceneRect(element);
          const { left, top, right, bottom } = element.getBoundingClientRect();
          const x = (at: number) => (100 * (at - box.left)) / box.width;
          const y = (at: number) => (100 * (at - box.top)) / box.height;
          return {
            key: `${index}#${element.id}`,
            id: element.id,
            rect: { left: x(left), top: y(top), right: x(right), bottom: y(bottom) },
          };
        })
    : [];

/** The QR rules of the shown scenes, each with where it is, keyed by its scene's run so a new run starts afresh. */
const watchesOf = (state: GameState): (QrWatch & { scope: SceneScope; ruleIndex: number })[] =>
  getShownScenes(state).flatMap(({ scope, component }) =>
    (component.rules ?? []).flatMap(({ on }, ruleIndex) =>
      "qr" in on
        ? [
            {
              scope,
              ruleIndex,
              rule: `${scope}#${sceneRun(state, scope)}#${ruleIndex}`,
              trigger: on,
              elements: elementsOf(scope, on.target),
            },
          ]
        : [],
    ),
  );

/** The scene box's height over its width, or 1 if there is none to measure. */
const sceneAspect = (): number => {
  const box = (
    document.querySelector(SCENE_BOX_SELECTOR) ?? document.querySelector(".gameViewport")
  )?.getBoundingClientRect();
  return box && box.width > 0 ? box.height / box.width : 1;
};

/** Fires QR rules as codes come, go, cover elements and come near them. */
function useQrTriggers({ stateRef, fire }: QrRuleFiring) {
  const { qrStillWithin } = useAppConfig();
  const [monitor] = useState(() => new QrMonitor());
  return useCallback(
    (codes: SceneQr[], now: number) => {
      const watches = watchesOf(stateRef.current);
      const measures = { aspect: sceneAspect(), stillWithin: qrStillWithin };
      monitor.update(codes, watches, now, measures).forEach(({ rule, code, element }: QrFiring) => {
        const watch = watches.find((each) => each.rule === rule);
        if (!watch) return;
        const event = {
          ...NO_EVENT,
          id: element?.id ?? "",
          qr: { text: code.text, index: codes.findIndex(({ id }) => id === code.id) },
        };
        fire(watch.scope, (_, ruleIndex) => (ruleIndex === watch.ruleIndex ? event : undefined));
      });
    },
    [stateRef, fire, monitor, qrStillWithin],
  );
}

/** Takes the codes the camera reads: the codes now, when, and the challenges their texts answer. */
export type OnQrCodes = (codes: SceneQr[], now: number, autoSubmit: ResolvedQr["autoSubmit"]) => void;

/**
 * Gives rules and templates the QR codes the camera reads (`game.qr`): at once as codes come and go, and at most
 * `qrUpdatesPerSecond` a second while they move. Each code that appears is submitted as an answer to `autoSubmit`'s
 * challenges. QR rules fire as their codes come, go, cover elements and come near them.
 */
export function useQrCodes(setGameState: Dispatch<SetStateAction<GameState>>, rules: QrRuleFiring): OnQrCodes {
  const { qrUpdatesPerSecond } = useAppConfig();
  const last = useRef({ ids: "", at: -Infinity, published: NO_QR });
  const seen = useRef(new Set<number>());
  const triggers = useQrTriggers(rules);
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
      if (changed || answers.length > 0) {
        setGameState((state) => {
          const next = changed ? { ...state, session: { ...state.session, qr: published } } : state;
          return answers.reduce(
            (answered, text) => autoSubmit.reduce((s, at) => applyAnswer(s, at, text), answered),
            next,
          );
        });
      }
      // After publishing, so the rules' conditions see these codes
      triggers(codes, now);
    },
    [setGameState, qrUpdatesPerSecond, triggers],
  );
}
