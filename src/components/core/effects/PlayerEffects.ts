import type {
  ResolvedEffect,
  Resolved,
  GamePlayerChoice,
  GamePlayerFallEffect,
  GamePlayerOpacityEffect,
  GamePlayerRestoreEffect,
  GamePlayerSpinAwayEffect,
  GamePlayerStaticEffect,
} from "../../../entities/data/scenes/GameEffectData";
import type { SceneScope } from "../../../entities/state/GameState";
import { isDefined } from "../../../util/ObjectUtils";
import { centreOf } from "../../../vision/Tracking";
import type { PlayerRegistry } from "../../camera/PlayerRegistry";
import { PlayerStatic } from "../../camera/PlayerStatic";
import { groundPointOf } from "../../camera/PlayerPosition";
import { fallKeyframes, fallLine, floorTilesIn } from "./FallClip";
import type { RuleEvent } from "../logic/GameRuleUtils";
import { easingFunction } from "./EasingProbe";
import type { ScreenPoint } from "./EffectTargets";
import type { EffectRun, ItemEffects } from "./ItemEffects";
import { offscreenDistance, spinAwayKeyframes, spinAwayPath, type ScreenSize } from "./SpinAway";

/** The wrapper of the player with this number; effects stay with it, as it stays with them. */
const wrapperOfNumber = (number: number | undefined): HTMLElement | null =>
  number === undefined ? null : document.querySelector<HTMLElement>(`.player-${number}`);

/** Whether a player's image is mirrored on screen, so their body is on the other side of their canvas. */
const isMirrored = (wrapper: HTMLElement): boolean =>
  wrapper.querySelector("canvas")?.style.transform.includes("scaleX(-1)") === true;

/** How large a falling player is by the time they've gone, for a gentle sense of distance. */
const FALL_SCALE = 0.8;

/** Where a falling player's feet are taken to be, as percentages of the frame, when nothing says: bottom centre. */
const FEET_UNKNOWN = { x: 50, y: 100 };

/** How far up the frame the top of a person's silhouette is, as a fraction of its height. */
export const silhouetteTop = (mask: Uint8Array, width: number, height: number): number => {
  const first = mask.indexOf(1);
  return first < 0 || height <= 0 ? 1 : Math.floor(first / width) / height;
};

/** Who a player effect applies to, of those it can apply to. */
const chosenIds = (
  choice: GamePlayerChoice | undefined,
  event: RuleEvent,
  players: PlayerRegistry,
  where: string,
): number[] => {
  if (choice === "all") return players.playingIds();
  if (event.player === 0) {
    console.warn(`${where}: no player fired this rule, so there's nobody for it to apply to; try players: "all"`);
    return [];
  }
  // By their id where known, which isn't given to anyone else if they leave, so a late effect can't reach a newcomer
  const id = event.playerId ?? players.idOf(event.player);
  return id === undefined || players.numberOf(id) === undefined ? [] : [id];
};

/** What a player effect needs to know about the rule that started it. */
export interface PlayerEffectRun extends EffectRun {
  /** The scene whose rule started it. */
  scope: SceneScope;
  /** The event its rule fired with. */
  event: RuleEvent;
  /** Where the action is in the game's rules, for error messages. */
  where: string;
}

/**
 * Plays effects on players: on their wrappers, which stay with them, and in what the registry knows has happened to
 * them. Those that move a player use the same animations as effects on items.
 */
export class PlayerEffects {
  private readonly effects: ItemEffects;
  private readonly players: PlayerRegistry;
  /** How to report each running static's end, for when it is stopped rather than running out. */
  private readonly staticEnds = new WeakMap<PlayerStatic, () => void>();

  constructor(effects: ItemEffects, players: PlayerRegistry) {
    this.effects = effects;
    this.players = players;
  }

  /**
   * Starts an effect on the players it chooses.
   * @returns how many it started on
   */
  play(effect: ResolvedEffect, run: PlayerEffectRun): number {
    const choice = "players" in effect ? effect.players : undefined;
    const ids = chosenIds(choice, run.event, this.players, run.where);
    for (const id of ids) this.playOn(id, effect, run);
    return ids.length;
  }

  /**
   * Ends what has happened to a player, as their scene has ended. If they are to stay removed, one on the way goes
   * straight to removed; one already there stays.
   */
  end(id: number, keepRemoved: boolean): void {
    const wrapper = wrapperOfNumber(this.players.numberOf(id));
    const state = this.players.stateOf(id);
    if (keepRemoved && state === "removed") return;
    if (keepRemoved && state === "leaving") {
      if (wrapper !== null) this.effects.finish(wrapper);
      this.players.finishLeaving(id);
      return;
    }
    this.restore(id, wrapper);
  }

  /**
   * The wrappers of the chosen players: everyone playing, or the one who fired the rule. That one is found by their id
   * where known, as for effects, so a late reward can't reach a newcomer given their number.
   */
  wrappersOf(choice: GamePlayerChoice, event: RuleEvent): HTMLElement[] {
    const ids = choice === "all" ? this.players.playingIds() : [event.playerId ?? this.players.idOf(event.player)];
    return ids.map((id) => wrapperOfNumber(id === undefined ? undefined : this.players.numberOf(id))).filter(isDefined);
  }

  /** Where on screen the centre of a player's body is, given the wrapper around their canvas. */
  bodyCentre(wrapper: Element): ScreenPoint {
    const rect = wrapper.getBoundingClientRect();
    const fallback = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const number = wrapper instanceof HTMLElement ? Number(wrapper.dataset.player) : 0;
    const id = this.players.idOf(number);
    const person = id === undefined ? undefined : this.players.lastOf(id);
    const { width, height } = this.players.frameSize();
    const centre = person === undefined ? null : centreOf(person, width);
    if (centre === null || width === 0 || height === 0 || !(wrapper instanceof HTMLElement)) return fallback;
    const across = isMirrored(wrapper) ? 1 - centre.x / width : centre.x / width;
    return { x: rect.left + across * rect.width, y: rect.top + (centre.y / height) * rect.height };
  }

  /** Starts an effect on one player. */
  private playOn(id: number, effect: ResolvedEffect, run: PlayerEffectRun): void {
    const wrapper = wrapperOfNumber(this.players.numberOf(id));
    this.players.touch(id, run.scope);
    if (effect.effect === "player-fall") this.leave(id, wrapper, run, (leaving) => this.fall(leaving, id, effect, run));
    else if (effect.effect === "player-spin-away") {
      this.leave(id, wrapper, run, (leaving) => this.spin(leaving, id, effect, run));
    } else if (effect.effect === "player-restore") this.restore(id, wrapper, effect, run);
    else if (effect.effect === "player-static") this.startStatic(id, wrapper, effect, run);
    else if (effect.effect === "stop") this.stop(id, wrapper, effect.stop);
    else if (effect.effect === "player-freeze" || effect.effect === "player-unfreeze") {
      this.setFrozen(id, effect.effect === "player-freeze", run);
      if (wrapper !== null) run.onEnd(wrapper);
    } else if (wrapper !== null) this.playOnWrapper(wrapper, effect, run);
  }

  /** Starts an effect that only changes how a player is drawn. */
  private playOnWrapper(wrapper: HTMLElement, effect: ResolvedEffect, run: EffectRun): void {
    if (effect.effect === "player-invisible" || effect.effect === "player-visible") this.fade(wrapper, effect, run);
  }

  /** Puts static on a player, in place of any they have. It ends by itself after a set duration, or when stopped. */
  private startStatic(
    id: number,
    wrapper: HTMLElement | null,
    effect: Resolved<GamePlayerStaticEffect>,
    run: EffectRun,
  ): void {
    const { pixelSize = 0.5, proportion = 0.5, easeMs = 500, durationMs = "indefinite", easing = "linear" } = effect;
    const settings = {
      pixelSize,
      proportion,
      easeMs,
      easeOutMs: effect.easeOutMs ?? easeMs,
      durationMs: durationMs === "indefinite" ? undefined : durationMs,
      easing: easing === "linear" ? (progress: number) => progress : easingFunction(easing),
      still: run.safeMotion,
    };
    const running = new PlayerStatic(settings, performance.now());
    this.players.setStatic(id, running);
    this.staticEnds.set(running, () => wrapper !== null && run.onEnd(wrapper));
    if (durationMs === "indefinite") return;
    setTimeout(() => {
      if (this.players.staticOf(id) !== running) return; // restored, stopped or started again since
      this.players.setStatic(id, undefined);
      this.staticEnds.delete(running);
      if (wrapper !== null) run.onEnd(wrapper);
    }, durationMs);
  }

  /** Stops effects on a player: static fades away, ending its action once gone, and anything else ends at once. */
  private stop(id: number, wrapper: HTMLElement | null, name: string | undefined): void {
    if (wrapper !== null) this.effects.stop([wrapper], name);
    const running = this.players.staticOf(id);
    if (running === undefined || (name !== undefined && name !== "player-static")) return;
    running.stop(performance.now());
    const end = this.staticEnds.get(running);
    this.staticEnds.delete(running);
    setTimeout(() => {
      if (this.players.staticOf(id) === running) this.players.setStatic(id, undefined);
      end?.();
    }, running.easeOutMs);
  }

  /** Freezes or unfreezes a player, unless they are leaving or have gone. */
  private setFrozen(id: number, frozen: boolean, { scope }: PlayerEffectRun): void {
    const state = this.players.stateOf(id);
    if (frozen && state === "active") this.players.freeze(id, scope);
    if (!frozen && state === "frozen") this.players.restore(id);
  }

  /** Starts a player leaving, if they aren't already, going as `go` says; they are removed as it ends. */
  private leave(
    id: number,
    wrapper: HTMLElement | null,
    run: PlayerEffectRun,
    go: (wrapper: HTMLElement) => void,
  ): void {
    const state = this.players.stateOf(id);
    if (state === "leaving" || state === "removed") return;
    this.players.startLeaving(id, run.scope);
    if (wrapper !== null) go(wrapper);
    else this.players.finishLeaving(id);
  }

  /**
   * Drops a player off the scene, shrinking a little about their feet, and into the floor where they stood: hidden
   * below the floor line {@link fallLine} finds, if any.
   */
  private fall(wrapper: HTMLElement, id: number, effect: Resolved<GamePlayerFallEffect>, run: EffectRun): void {
    const person = this.players.lastOf(id);
    const { width, height } = this.players.frameSize();
    const top = person === undefined ? 0 : silhouetteTop(person.mask, width, height);
    const placement = this.players.placementOf(id);
    const ground = placement?.where.ground ?? (person && groundPointOf(person.mask, width)) ?? FEET_UNKNOWN;
    const mirrored = isMirrored(wrapper);
    const inWrapper = ({ x, y }: ScreenPoint): ScreenPoint => ({ x: mirrored ? 1 - x : x, y });
    const origin = inWrapper({ x: ground.x / 100, y: ground.y / 100 });
    const line = placement && fallLine(placement, floorTilesIn(document));
    wrapper.style.transformOrigin = `${origin.x * 100}% ${origin.y * 100}%`;
    const motion = { origin, distance: 1 - top, scale: FALL_SCALE };
    const keyframes = fallKeyframes(motion, line && [inWrapper(line[0]), inWrapper(line[1])]);
    this.effects.playToEnd({ element: wrapper, name: effect.effect }, keyframes, effect, this.leaving(id, run));
  }

  /** Knocks a player off the scene, turning about the centre of their body. */
  private spin(wrapper: HTMLElement, id: number, effect: Resolved<GamePlayerSpinAwayEffect>, run: EffectRun): void {
    const { zoom = 1, opacity = 1, easing = "ease-out", durationMs = 1000 } = effect;
    const { degrees, turn } = spinAwayPath(effect);
    const rect = wrapper.getBoundingClientRect();
    const centre = this.bodyCentre(wrapper);
    const fromCorner = { x: centre.x - rect.left, y: centre.y - rect.top };
    wrapper.style.transformOrigin = `${fromCorner.x}px ${fromCorner.y}px`;
    const person = this.players.lastOf(id);
    const size = this.players.frameSize();
    const radius = this.reachOf(person?.mask, size, rect) * zoom;
    const distance = offscreenDistance(fromCorner, radius, degrees, rect);
    const [from, to] = spinAwayKeyframes(degrees, turn, distance, zoom);
    const keyframes = [
      { ...from, opacity: 1 },
      { ...to, opacity },
    ];
    const on = { element: wrapper, name: effect.effect };
    this.effects.playToEnd(on, keyframes, { durationMs, easing, composite: "replace" }, this.leaving(id, run));
  }

  /** The furthest a person's silhouette reaches from its middle, on screen. */
  private reachOf(mask: Uint8Array | undefined, { width, height }: ScreenSize, rect: ScreenSize): number {
    if (mask === undefined || width === 0 || height === 0) return Math.hypot(rect.width, rect.height);
    let [left, right, top, bottom] = [width, 0, height, 0];
    for (let i = 0; i < mask.length; i++) {
      if (mask[i] !== 1) continue;
      const x = i % width;
      const y = (i - x) / width;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const across = ((right - left) / width) * rect.width;
    const down = ((bottom - top) / height) * rect.height;
    return Math.hypot(across, down);
  }

  /** The same run, removing the player as the effect ends, before rules hear of it. */
  private leaving(id: number, run: EffectRun): EffectRun {
    return {
      ...run,
      onEnd: (element) => {
        this.players.finishLeaving(id);
        run.onEnd(element);
      },
    };
  }

  /** Fades a player out or in, where they stay. */
  private fade(
    wrapper: HTMLElement,
    { effect, durationMs = 0, easing = "linear" }: Resolved<GamePlayerOpacityEffect>,
    run: EffectRun,
  ): void {
    const from = getComputedStyle(wrapper).opacity;
    const keyframes = [{ opacity: from }, { opacity: effect === "player-invisible" ? 0 : 1 }];
    const timing = { durationMs, easing, composite: "replace" as const };
    this.effects.playToEnd({ element: wrapper, name: "player-opacity" }, keyframes, timing, run);
  }

  /** Returns a player to normal, fading them back in if anything had happened to them. */
  private restore(
    id: number,
    wrapper: HTMLElement | null,
    effect?: Resolved<GamePlayerRestoreEffect>,
    run?: EffectRun,
  ): void {
    const wasAffected =
      this.players.stateOf(id) !== "active" ||
      this.players.staticOf(id) !== undefined ||
      (wrapper !== null && this.effects.isRunning(wrapper));
    this.players.restore(id);
    if (wrapper === null) return;
    this.effects.stop([wrapper], undefined);
    wrapper.style.removeProperty("transform-origin");
    if (effect === undefined || run === undefined) return;
    const durationMs = effect.durationMs ?? 500;
    if (!wasAffected || durationMs === "indefinite") {
      run.onEnd(wrapper);
      return;
    }
    const keyframes = [{ opacity: 0 }, { opacity: 1 }];
    this.effects.playOnce({ element: wrapper, name: effect.effect }, keyframes, { duration: durationMs }, run);
  }
}
