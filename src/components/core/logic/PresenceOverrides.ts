import type { GamePresenceCondition, GamePresenceGroup } from "../../../entities/data/scenes/GameTriggerData";
import type { SceneScope } from "../../../entities/state/GameState";

/** A presence condition in one shown scene. */
export interface ScenePresence extends GamePresenceCondition {
  /** The scene the condition belongs to. */
  scope: SceneScope;
}

/** What a presence condition is doing: what the camera sees, what the menu forces, and so how rules see it. */
export interface PresenceState {
  /** Whether the camera sees anyone in the condition. */
  detected: boolean;
  /** Forced on or off from the menu; undefined when not forced. */
  override: boolean | undefined;
  /** `override ?? detected`: what rules act on. */
  acting: boolean;
}

/** The edge to fire when a condition's acting state changes. */
export type PresenceEdge = "enter" | "exit";

const keyOf = ({ scope, interact, target }: ScenePresence): string => `${scope}|${interact}|${target}`;

/** The body-part groups whose presence can be overridden. */
export const PRESENCE_GROUPS: readonly GamePresenceGroup[] = ["near", "hand", "foot", "head", "body", "any"];
/** The two edges of a presence condition. */
const EDGES: readonly PresenceEdge[] = ["enter", "exit"];

/** A camera interaction read as a presence condition's group and edge. */
export interface PresenceInteraction {
  /** Eg. `near` for `near-enter`. */
  group: GamePresenceGroup;
  /** Eg. `enter` for `near-enter`. */
  edge: PresenceEdge;
}

/** The presence group and edge of an interaction, eg. `near` and `enter` for `near-enter`; undefined for others. */
export const presenceOf = (interaction: string): PresenceInteraction | undefined => {
  const [prefix, suffix] = interaction.split("-");
  const group = PRESENCE_GROUPS.find((name) => name === prefix);
  const edge = EDGES.find((name) => name === suffix);
  return group !== undefined && edge !== undefined ? { group, edge } : undefined;
};

/**
 * Presence conditions as the camera's enter and exit events report them, and as the menu overrides them. An overridden
 * condition's camera events are swallowed; setting or clearing an override gives the edge rules should see.
 */
export class PresenceOverrides {
  /** Who is in each condition: a player and element pair, so one player in two matching elements counts twice. */
  private inside = new Map<string, Set<string>>();
  private overrides = new Map<string, boolean>();

  /**
   * Follows one camera event for a condition.
   * @param who identifies the player and element, so their exit matches their enter
   * @returns whether rules should see it: false while the condition is overridden
   */
  observe(presence: ScenePresence, edge: PresenceEdge, who: string): boolean {
    const key = keyOf(presence);
    const inside = this.inside.get(key) ?? new Set<string>();
    if (edge === "enter") inside.add(who);
    else inside.delete(who);
    this.inside.set(key, inside);
    return !this.overrides.has(key);
  }

  /** The condition's states. */
  state(presence: ScenePresence): PresenceState {
    const key = keyOf(presence);
    const detected = (this.inside.get(key)?.size ?? 0) > 0;
    const override = this.overrides.get(key);
    return { detected, override, acting: override ?? detected };
  }

  /**
   * Forces a condition on or off, or back to what the camera sees.
   * @returns the edge rules should see, or undefined if how they see it hasn't changed
   */
  set(presence: ScenePresence, override: boolean | undefined): PresenceEdge | undefined {
    const before = this.state(presence).acting;
    if (override === undefined) this.overrides.delete(keyOf(presence));
    else this.overrides.set(keyOf(presence), override);
    const after = this.state(presence).acting;
    return before === after ? undefined : after ? "enter" : "exit";
  }

  /**
   * Forgets who is in a scene's conditions, as it resets and the camera starts afresh. Its overrides stay.
   * @param keepOverrides false when the scene is no longer shown, which drops its overrides too
   */
  forget(scope: SceneScope, keepOverrides = true): void {
    const prefix = `${scope}|`;
    for (const key of this.inside.keys()) if (key.startsWith(prefix)) this.inside.delete(key);
    if (keepOverrides) return;
    for (const key of this.overrides.keys()) if (key.startsWith(prefix)) this.overrides.delete(key);
  }
}
