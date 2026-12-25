/**
 * How a speaking caricature moves beyond its CSS flap and jerk: it falls quiet (mouth shut, arms at rest) while its
 * sound does, hops now and then, leans, and flaps its head to either side. See docs/game-data.md, "Caricatures".
 */

/** A sound's loudness over time: its RMS level in dBFS, window by window. */
export interface Envelope {
  /** Each window's length, in seconds. */
  windowSeconds: number;
  /** Each window's level, in dBFS (-Infinity for silence). */
  db: Float32Array;
}

/** The loudness of the samples in windows of `windowMs`. */
export const loudnessEnvelope = (samples: Float32Array, sampleRate: number, windowMs = 50): Envelope => {
  const size = Math.max(1, Math.round((sampleRate * windowMs) / 1000));
  const db = new Float32Array(Math.ceil(samples.length / size));
  for (let window = 0; window < db.length; window++) {
    const part = samples.subarray(window * size, (window + 1) * size);
    const power = part.reduce((sum, sample) => sum + sample * sample, 0) / part.length;
    db[window] = 10 * Math.log10(power);
  }
  return { windowSeconds: size / sampleRate, db };
};

/** Whether the sound has been below `thresholdDb` for the `quietMs` up to `seconds` into it. */
export const quietAt = (envelope: Envelope, seconds: number, thresholdDb: number, quietMs: number): boolean => {
  const last = Math.floor(seconds / envelope.windowSeconds);
  const first = Math.floor((seconds - quietMs / 1000) / envelope.windowSeconds);
  if (first < 0) return false;
  for (let window = first; window <= last; window++) {
    // Past the sound's end counts as quiet
    if ((envelope.db[window] ?? -Infinity) >= thresholdDb) return false;
  }
  return true;
};

/** Each sound's envelope, by URL: worked out once, and undefined if it can't be decoded. */
const envelopes = new Map<string, Promise<Envelope | undefined>>();

/**
 * Fetches and decodes a sound, to know when it is quiet. An offline context decodes without a user gesture and
 * leaves the sound's playback alone.
 * ponytail: the first channel only, as the voices are mono.
 */
export const envelopeOf = (url: string): Promise<Envelope | undefined> => {
  let envelope = envelopes.get(url);
  if (!envelope) {
    envelope = fetch(url)
      .then((response) => response.arrayBuffer())
      .then((data) => new OfflineAudioContext(1, 1, 44100).decodeAudioData(data))
      .then((buffer) => loudnessEnvelope(buffer.getChannelData(0), buffer.sampleRate))
      .catch(() => undefined);
    envelopes.set(url, envelope);
  }
  return envelope;
};

/** Set on a speaking caricature while its sound is quiet: its mouth shuts and its arms rest. */
export const QUIET_ATTRIBUTE = "data-quiet";

/** A caricature's motion settings, from its attributes, as {@link motionSettings} reads them. */
export interface MotionSettings {
  /** The level, in dBFS, below which its sound counts as quiet. */
  quietThreshold: number;
  /** How long its sound must stay quiet before it rests, in ms. */
  quietMs: number;
  /** The chance, 0 to 1, of a hop at each bounce chance. */
  bounceFactor: number;
  /** The time between bounce chances, in ms. */
  bounceEveryMs: number;
  /** The chance, 0 to 1, of a lean at each lean chance. */
  leanFactor: number;
  /** The time between lean chances, in ms. */
  leanEveryMs: number;
  /** Whether each head flap hinges on a side chosen at random. */
  mirror: boolean;
}

/** Each motion attribute, the setting it gives, and its default. */
export const MOTION_ATTRIBUTES = {
  /** Fairly low: room noise, not a soft word. */
  "data-quiet-threshold": ["quietThreshold", -40],
  /** Longer than the gaps between words. */
  "data-quiet-ms": ["quietMs", 400],
  /** No hops unless asked for. */
  "data-bounce-factor": ["bounceFactor", 0],
  /** A chance of a hop every 2 s. */
  "data-bounce-every-ms": ["bounceEveryMs", 2000],
  /** No leans unless asked for. */
  "data-lean-factor": ["leanFactor", 0],
  /** A chance of a lean every second. */
  "data-lean-every-ms": ["leanEveryMs", 1000],
} as const;

/** A caricature's motion settings: each attribute's number, or its default if it is missing or not a number. */
export const motionSettings = (caricature: Element): MotionSettings => {
  const settings = { mirror: caricature.hasAttribute("data-talk-animation-mirror") } as MotionSettings;
  for (const [attribute, [setting, fallback]] of Object.entries(MOTION_ATTRIBUTES)) {
    const value = Number(caricature.getAttribute(attribute) ?? undefined);
    settings[setting] = Number.isFinite(value) ? value : fallback;
  }
  return settings;
};

/** A hop's sideways reach and rise, in percent of the figure, and its time. */
const HOP = { across: 8, rise: 6, ms: 300 };
/** The most a figure leans, in degrees, and how quickly it jerks to a lean, and back upright. */
const LEAN = { degrees: 10, ms: 80, uprightMs: 150 };

/** Moves a caricature to a new pose, from where its last move of the same kind left it, adding to its own styles. */
const moveTo = (
  caricature: HTMLElement,
  last: Animation | undefined,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
): Animation => {
  last?.cancel();
  return caricature.animate(keyframes, { ...options, composite: "add", fill: "forwards" });
};

/** A hop from one spot to the other, in percent of the figure: across, rising half way. */
const hopKeyframes = (from: number, to: number): Keyframe[] => [
  { translate: `${from}% 0` },
  { translate: `${(from + to) / 2}% ${-HOP.rise}%` },
  { translate: `${to}% 0` },
];

/** Hinges each head-top flap on a side chosen afresh, as it starts. */
const flapFlipper = (random: () => number) => (event: Event) => {
  if (event.target instanceof HTMLElement && event.target.dataset.role === "head-top")
    event.target.style.setProperty("--caricature-flap-side", random() < 0.5 ? "1" : "-1");
};

/** What a speaking caricature is doing in a frame. */
export interface MotionFrame {
  /** The time, in ms. */
  now: number;
  /** Speaking and not paused. */
  speaking: boolean;
  /** Its sound has been quiet long enough. */
  quiet: boolean;
}

/** A caricature's motion, as {@link motionTicker} makes it. */
export interface MotionTicker {
  /** Moves it for one frame. */
  tick: (frame: MotionFrame) => void;
  /** Ends its motion as it stops speaking: it stands upright, where its last hop left it. */
  stop: () => void;
}

/**
 * A caricature's motion, frame by frame: `tick` sets `data-quiet`, and hops and leans it while it animates (speaks,
 * unpaused, not quiet); `stop` stands it upright. Hops and leans add to its own `translate` and `rotate`, which leaves
 * floor placement's `transform`, and its pivot between the feet, alone.
 */
export const motionTicker = (
  caricature: HTMLElement,
  { random = Math.random, reducedMotion = false }: { random?: () => number; reducedMotion?: boolean } = {},
): MotionTicker => {
  const settings = motionSettings(caricature);
  let animatingSince: number | undefined;
  let nextBounce = 0;
  let nextLean = 0;
  let hopped = false;
  let angle = 0;
  let hop: Animation | undefined;
  let lean: Animation | undefined;

  const leanTo = (to: number, duration: number) => {
    lean = moveTo(caricature, lean, [{ rotate: `${angle}deg` }, { rotate: `${to}deg` }], { duration });
    angle = to;
  };
  const bounce = () => {
    const keyframes = hopped ? hopKeyframes(-HOP.across, 0) : hopKeyframes(0, -HOP.across);
    hop = moveTo(caricature, hop, keyframes, { duration: HOP.ms, easing: "ease-in-out" });
    hopped = !hopped;
  };
  const flipFlap = flapFlipper(random);
  if (settings.mirror) caricature.addEventListener("animationiteration", flipFlap);

  const tick = ({ now, speaking, quiet }: MotionFrame): void => {
    caricature.toggleAttribute(QUIET_ATTRIBUTE, speaking && quiet);
    if (!speaking || quiet || reducedMotion) {
      animatingSince = undefined;
      return;
    }
    if (animatingSince === undefined) {
      animatingSince = nextBounce = nextLean = now;
    }
    if (now >= nextBounce) {
      if (random() < settings.bounceFactor) bounce();
      nextBounce += settings.bounceEveryMs;
    }
    if (now >= nextLean) {
      if (random() < settings.leanFactor) leanTo((random() * 2 - 1) * LEAN.degrees, LEAN.ms);
      nextLean += settings.leanEveryMs;
    }
  };

  const stop = (): void => {
    caricature.removeAttribute(QUIET_ATTRIBUTE);
    caricature.removeEventListener("animationiteration", flipFlap);
    if (angle !== 0) leanTo(0, LEAN.uprightMs);
  };

  return { tick, stop };
};

/** Set on a caricature while it speaks; `paused` while its speech is paused. */
export const SPEAKING_ATTRIBUTE = "data-speaking";

/** The sound each moving caricature speaks with now, and its envelope once decoded. */
const running = new WeakMap<HTMLElement, { audio?: HTMLAudioElement; envelope?: Envelope }>();

/**
 * Moves a caricature that has started speaking, frame by frame, until it stops speaking or leaves the page. A
 * caricature already moving carries on, with the new sound.
 */
export const startMotion = (caricature: HTMLElement, audio?: HTMLAudioElement): void => {
  const speech: { audio?: HTMLAudioElement; envelope?: Envelope } = { audio };
  if (audio) void envelopeOf(audio.src).then((envelope) => (speech.envelope = envelope));
  const moving = running.has(caricature);
  running.set(caricature, speech);
  if (moving) return;
  const { quietThreshold, quietMs } = motionSettings(caricature);
  const ticker = motionTicker(caricature, { reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches });
  const frame = (now: number) => {
    const state = caricature.getAttribute(SPEAKING_ATTRIBUTE);
    if (state === null || !caricature.isConnected) {
      running.delete(caricature);
      return ticker.stop();
    }
    const current = running.get(caricature);
    const quiet =
      current?.audio !== undefined &&
      current.envelope !== undefined &&
      quietAt(current.envelope, current.audio.currentTime, quietThreshold, quietMs);
    ticker.tick({ now, speaking: state === "", quiet });
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
};
