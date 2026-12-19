import type { GameRule } from "../../../entities/data/scenes/GameSceneData";
import type {
  GameManualTriggerData,
  GamePresenceCondition,
  GamePresenceGroup,
} from "../../../entities/data/scenes/GameTriggerData";
import { triggerInteractions } from "./GameRuleUtils";

/** Whether a rule fires on its condition's group entering or leaving the condition's target. */
const listensFor = ({ on }: GameRule, { interact, target }: GamePresenceCondition): boolean =>
  "interact" in on &&
  on.target === target &&
  triggerInteractions(on).some((name) => name === `${interact}-enter` || name === `${interact}-exit`);

/** The presence groups that can be overridden, to check data that skipped the schema. */
const GROUPS: readonly GamePresenceGroup[] = ["near", "hand", "foot", "head", "body", "any"];

/**
 * Checks one manual trigger: a name, and overrides that rules of the scene listen for.
 * @throws naming `where` if not
 */
const checkManualTrigger = ({ name, overrides }: GameManualTriggerData, rules: GameRule[], where: string): void => {
  if (name.trim() === "") throw new Error(`${where}.name: a manual trigger needs a name to show in the menu`);
  if (overrides?.length === 0) throw new Error(`${where}.overrides: leave it out rather than empty`);
  (overrides ?? []).forEach((condition, o) => {
    const at = `${where}.overrides[${o}]`;
    if (!GROUPS.includes(condition.interact)) throw new Error(`${at}: "${condition.interact}" can't be overridden`);
    if (!rules.some((rule) => listensFor(rule, condition))) {
      throw new Error(`${at}: no rule listens for ${condition.interact}-enter or -exit on "${condition.target}"`);
    }
  });
};

/**
 * Checks a scene's manual triggers, and that every `manual` rule names one of them.
 * @throws naming the scene's `path`, on a duplicate id, a missing name, an override no rule listens for, or a rule
 * naming a manual trigger the scene doesn't have
 */
export const checkManualTriggers = (
  triggers: GameManualTriggerData[] | undefined,
  rules: GameRule[] | undefined,
  path: string,
): void => {
  const ids = new Set<string>();
  (triggers ?? []).forEach((trigger, t) => {
    const where = `${path} › manualTriggers[${t}]`;
    if (ids.has(trigger.id)) throw new Error(`${where}.id: "${trigger.id}" is already a manual trigger here`);
    ids.add(trigger.id);
    checkManualTrigger(trigger, rules ?? [], where);
  });
  (rules ?? []).forEach(({ on }, r) => {
    if ("manual" in on && !ids.has(on.manual)) {
      throw new Error(`${path} › rules[${r}].on.manual: there is no manual trigger "${on.manual}" in this scene`);
    }
  });
};
