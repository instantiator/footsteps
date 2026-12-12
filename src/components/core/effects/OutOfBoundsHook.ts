import { useEffect, useRef, type RefObject } from "react";
import type { GameFloorBounds, GameOutOfBoundsTrigger } from "../../../entities/data/scenes/GameTriggerData";
import type { GameState, SceneScope } from "../../../entities/state/GameState";
import { BOUND_AXES, floorValue, withExpressionsWorkedOut, type BoundSide } from "../layout/FloorValues";
import { evaluate, NO_EVENT, type RuleEnvironment } from "../logic/RuleActions";
import type { fireRules } from "../logic/ActionRuns";
import { getShownScenes, type ShownScene } from "../logic/RenderDataUtils";
import { sceneRoots } from "../logic/TemplateUtils";
import { wallsIn } from "../weather/WeatherExtent";

/** A shown rule with an `outOfBounds` trigger. */
interface Watch {
  scope: SceneScope;
  ruleIndex: number;
  on: GameOutOfBoundsTrigger;
}

/** The floor attribute each axis is read from. */
const ATTRIBUTES = { x: "data-floor-x", y: "data-floor-y", z: "data-floor-height" } as const;

/** Whether a side's limit is passed: the least sides by going under it, the most by going over. */
const LEAST: readonly BoundSide[] = ["left", "rear", "bottom"];

/** An element's value on an axis: its own, or that of its first floor item with one. */
const valueOn = (element: Element, attribute: string): number | undefined => {
  const item = element.hasAttribute(attribute) ? element : element.querySelector(`[${attribute}]`);
  const value = Number(item?.getAttribute(attribute) ?? NaN);
  return Number.isFinite(value) ? value : undefined;
};

/**
 * Whether an element is outside an area, on any side whose limit can be worked out and that it has a value for.
 * @param limit a side's limit, or undefined if it can't be worked out
 */
export const isOutside = (element: Element, limit: (side: BoundSide) => number | undefined): boolean =>
  (Object.keys(BOUND_AXES) as BoundSide[]).some((side) => {
    const [value, edge] = [valueOn(element, ATTRIBUTES[BOUND_AXES[side]]), limit(side)];
    if (value === undefined || edge === undefined) return false;
    return LEAST.includes(side) ? value < edge : value > edge;
  });

/**
 * A side's limit, from the scene's state now and the walls about the element. Places on the page are worked out once
 * for each value, so a missing wall is only logged once.
 */
const limitOf = (
  run: { env: RuleEnvironment; scene: ShownScene; state: GameState },
  bounds: GameFloorBounds,
  places: Map<string, number | undefined>,
  element: Element,
) => {
  const walls = wallsIn(element.closest("#game-viewport") ?? element.ownerDocument.body);
  return (side: BoundSide): number | undefined => {
    const where = `${run.scene.scope} › outOfBounds.${side}`;
    const given = bounds[side];
    const worked =
      given === undefined
        ? undefined
        : withExpressionsWorkedOut(
            given,
            (source) => evaluate({ ...run, event: NO_EVENT }, run.state, source, where),
            where,
          );
    if (worked === undefined) return undefined;
    const key = `${where} ${JSON.stringify(worked)}`;
    if (!places.has(key)) places.set(key, floorValue(worked, { walls }, where));
    return places.get(key);
  };
};

/**
 * Fires each shown `outOfBounds` rule once for each element it watches, the first animation frame the element is
 * outside its area. It checks only while such a rule is shown.
 *
 * `ponytail:` checks every watched element every frame; check only moving items if scenes watch hundreds.
 */
export function useOutOfBounds(
  env: RuleEnvironment,
  gameState: GameState,
  {
    stateRef,
    fire,
  }: { stateRef: RefObject<GameState>; fire: (scope: SceneScope, pick: Parameters<typeof fireRules>[3]) => void },
) {
  const fired = useRef(new WeakSet<Element>());
  const key = JSON.stringify(
    getShownScenes(gameState).flatMap(({ scope, component }) =>
      (component.rules ?? []).flatMap((rule, ruleIndex) => ("outOfBounds" in rule.on ? [[scope, ruleIndex]] : [])),
    ),
  );
  useEffect(() => {
    const scenes = getShownScenes(stateRef.current);
    const watches = (JSON.parse(key) as [SceneScope, number][]).flatMap(([scope, ruleIndex]): Watch[] => {
      const on = scenes.find((scene) => scene.scope === scope)?.component.rules?.[ruleIndex]?.on;
      return on !== undefined && "outOfBounds" in on ? [{ scope, ruleIndex, on }] : [];
    });
    if (watches.length === 0) return;
    const places = new Map<string, number | undefined>();
    const check = () => {
      const state = stateRef.current;
      for (const { scope, ruleIndex, on } of watches) {
        const scene = getShownScenes(state).find((shown) => shown.scope === scope);
        if (scene === undefined) continue;
        for (const element of sceneRoots(scope).flatMap((root) => Array.from(root.querySelectorAll(on.target)))) {
          if (fired.current.has(element)) continue;
          if (!isOutside(element, limitOf({ env, scene, state }, on.outOfBounds, places, element))) continue;
          fired.current.add(element);
          const event = { id: element.id, interaction: "", player: 0 };
          fire(scope, (_, index) => (index === ruleIndex ? event : undefined));
        }
      }
      frame = requestAnimationFrame(check);
    };
    let frame = requestAnimationFrame(check);
    return () => cancelAnimationFrame(frame);
  }, [key, env, stateRef, fire]);
}
