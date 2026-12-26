import { isAbsolute, relative, resolve, sep } from "node:path";
import type { GameData } from "../src/entities/data/GameData";
import type { GameGuideData } from "../src/entities/data/GameGuideData";
import type { GameSceneBase } from "../src/entities/data/scenes/GameSceneData";
import type { GameSceneAvatarData } from "../src/entities/data/scenes/GameAvatarData";
import type { GameSceneTemplateSourceData } from "../src/entities/data/scenes/GameSceneTemplateComponentData";
import { templateMessages } from "../src/components/core/logic/TemplateChecks.ts";
import type { LayerHint } from "../src/components/core/scene/GameSceneComponent.tsx";
import { resolveNamedResets, unknownResetNames } from "../src/components/core/logic/NamedResets.ts";
import { styleShorthandWarnings } from "./style-checks.ts";
import { audioFormatWarning } from "./audio-checks.ts";

/** True unless the value is undefined or null. */
const isDefined = <T>(value: T | undefined | null): value is T => value !== undefined && value !== null;

/** True if the string is present and not only whitespace. */
const hasContent = (value: string | undefined): value is string => isDefined(value) && value.trim() !== "";

/** One reference that failed its check, located by its path in the source JSON. */
export interface ResourceProblem {
  /** Path to the failing field, e.g. `games.magic-trifle.resources.star.target`. */
  path: string;
  /** What went wrong, including the resolved file path or URL. */
  message: string;
}

/** How many references of each kind the checks examined. */
export interface CheckCounts {
  files: number;
  urls: number;
  names: number;
}

/** The outcome of checking one game or a whole repository. */
export interface CheckResult {
  problems: ResourceProblem[];
  /** What is probably a mistake, but doesn't stop the game working. */
  warnings: ResourceProblem[];
  checked: CheckCounts;
}

/** Answers whether a resolved path is a readable file. */
export type FileExists = (path: string) => Promise<boolean>;

/** The parts of a response the URL check needs. */
export interface UrlResponse {
  ok: boolean;
  status: number;
  statusText: string;
}

/** Requests a URL, rejecting when it cannot be reached. */
export type UrlRequest = (url: string) => Promise<UrlResponse>;

/** Everything the checks need, injected so the logic can be tested without disk or network. */
export interface CheckOptions {
  /** Directory that `local` targets resolve against. */
  siteRoot: string;
  /** Directory that `relative` targets resolve against: the repository's own directory. */
  repositoryRoot: string;
  /** Check only that URLs are well formed, without requesting them. */
  skipUrls: boolean;
  fileExists: FileExists;
  request: UrlRequest;
  /** Reads a file that exists, to check a template's text; without it, only embedded templates are read. */
  readText?: (path: string) => Promise<string>;
  /** Hashes a file that exists (SHA-256, hex), to check a resource's `sha256`; without it, checksums aren't checked. */
  hashFile?: (path: string) => Promise<string>;
  /**
   * Reads a referenced game's file that exists, returning the game or what is wrong with it (bad JSON, the schema);
   * without it, a reference is only checked for its file.
   */
  loadGame?: (path: string) => Promise<GameData | string>;
  /** Finds what would stop a game loading that the reference checks can't see, such as rules that don't compile. */
  gameProblems?: (game: GameData) => string[];
}

/** A target resolved to a path on disk, or the reason it cannot be. */
export type ResolvedTarget = { path: string } | { problem: string };

/**
 * Resolves a `local` or `relative` target to a path inside the root it belongs to,
 * rejecting anything that would read outside that root.
 */
export function resolveTargetOnDisk(
  kind: "local" | "relative",
  target: string,
  roots: { siteRoot: string; repositoryRoot: string },
): ResolvedTarget {
  const rootName = kind === "local" ? "site" : "repository";
  const root = resolve(kind === "local" ? roots.siteRoot : roots.repositoryRoot);
  if (target.trim() === "") return { problem: "target is empty" };
  if (isAbsolute(target)) return { problem: `target must be relative to the ${rootName} root: ${target}` };
  if (/^[a-z][a-z0-9+.-]*:/i.test(target)) return { problem: `target is a URL, so use type "url": ${target}` };

  const path = resolve(root, target);
  const inside = relative(root, path);
  if (inside === "" || inside === ".." || inside.startsWith(`..${sep}`) || isAbsolute(inside)) {
    return { problem: `target resolves outside the ${rootName} root: ${target}` };
  }
  return { path };
}

/** A file or URL target declared in the data. */
interface TargetReference {
  /** Path within the game, e.g. `resources.star.target`. */
  path: string;
  kind: "local" | "relative" | "url";
  target: string;
  /** The checksum the data declares for the file, if any. */
  sha256?: string;
}

/** A resource name referred to by the data, to be found in the game's `resources`. */
interface NameReference {
  path: string;
  name: string;
}

/** A template whose text is checked: embedded in the data, or in a file. */
interface TemplateReference {
  /** Path within the game, e.g. `scenes[0].component.interactionTemplate`. */
  path: string;
  /** The template's own text, if embedded. */
  content?: string;
  /** Its file, if not. */
  file?: { kind: "local" | "relative"; target: string };
  /** Whether its scene can ever show in 2.5D, where floor items do something. */
  can25D: boolean;
  /** The layer it draws into. */
  layer: LayerHint;
}

/** Everything collected from one game, with paths relative to the game. */
interface GameReferences {
  targets: TargetReference[];
  names: NameReference[];
  templates: TemplateReference[];
  problems: ResourceProblem[];
}

/** A scene to visit: one of the game's scenes, or a reset scene. */
type VisitedScene = Pick<
  GameSceneBase,
  "component" | "resetScene" | "avatar" | "requiredResources" | "cachedResources"
>;

/**
 * Visits every scene in the game, and their reset scenes, with its path relative to the game, and whether it can show
 * in 2.5D. That is the narrowest mode declared for it, of its own, its stage's and the game's. A stage's scene also
 * shows in 2.5D with any challenge that declares it.
 */
function eachScene(game: GameData, visit: (scene: VisitedScene, path: string, can25D: boolean) => void): void {
  const visitWithResets = (scene: VisitedScene, path: string, can25D: boolean): void => {
    visit(scene, path, can25D);
    const reset = scene.resetScene;
    if (isDefined(reset) && typeof reset !== "string")
      visitWithResets(reset, `${path}.resetScene`, can25D || reset.scene === "2.5D");
  };
  const mode = game.modules?.scene;
  game.scenes.forEach((scene, index) => visitWithResets(scene, `scenes[${index}]`, (scene.scene ?? mode) === "2.5D"));
  game.stages.forEach((stage, stageIndex) => {
    const stageMode = stage.scenes?.find((scene) => isDefined(scene.scene))?.scene ?? mode;
    const challengeScenes = stage.challenges.flatMap((challenge) => challenge.scenes);
    const any25D = challengeScenes.some((scene) => scene.scene === "2.5D");
    stage.scenes?.forEach((scene, index) =>
      visitWithResets(scene, `stages[${stageIndex}].scenes[${index}]`, (scene.scene ?? mode) === "2.5D" || any25D),
    );
    stage.challenges.forEach((challenge, challengeIndex) => {
      challenge.scenes.forEach((scene, index) =>
        visitWithResets(
          scene,
          `stages[${stageIndex}].challenges[${challengeIndex}].scenes[${index}]`,
          (scene.scene ?? stageMode) === "2.5D",
        ),
      );
    });
  });
}

/** What a template's text gets wrong, located at the template's path. */
const templateProblems = (text: string, { path, can25D, layer }: TemplateReference) => {
  const { problems, warnings } = templateMessages(text, can25D, layer);
  const located = (message: string) => ({ path, message });
  return { problems: problems.map(located), warnings: warnings.map(located) };
};

/** What a template refers to: its file or URL, the text to check, or what is wrong with it. */
const templateReferences = (
  template: GameSceneTemplateSourceData | undefined,
  path: string,
  scene: Pick<TemplateReference, "can25D" | "layer">,
): { target?: TargetReference; template?: TemplateReference; problem?: ResourceProblem } => {
  if (!isDefined(template)) return {};
  if (template.sourceType === "embedded") return { template: { path, content: template.content ?? "", ...scene } };
  const sourcePath = `${path}.templateSource`;
  if (!hasContent(template.templateSource))
    return { problem: { path: sourcePath, message: "templateSource is missing" } };
  const target = { path: sourcePath, kind: template.sourceType, target: template.templateSource };
  if (template.sourceType === "url") return { target };
  const file = { kind: template.sourceType, target: template.templateSource };
  return { target, template: { path: sourcePath, file, ...scene } };
};

/** The resources a scene lists to download: `requiredResources` and `cachedResources`. */
const sceneResourceNames = (scene: VisitedScene, scenePath: string): NameReference[] =>
  (["requiredResources", "cachedResources"] as const).flatMap((field) =>
    (scene[field] ?? []).map((name, index) => ({ path: `${scenePath}.${field}[${index}]`, name })),
  );

/** The game's resource files and URLs, with the checksums declared for them. */
const resourceTargets = (game: GameData): TargetReference[] =>
  Object.entries(game.resources ?? {}).map(([name, { type, target, sha256 }]) => ({
    path: `resources.${name}.target`,
    kind: type,
    target,
    sha256,
  }));

/** The pictures a game's guide and setup guide show: each stage's, challenge's, step's and setup step's. */
const guideResourceNames = (game: GameData): NameReference[] => {
  const names: NameReference[] = [];
  const addImages = (images: string[] | undefined, path: string) =>
    images?.forEach((name, index) => names.push({ path: `${path}.images[${index}]`, name }));
  const addGuide = (guide: GameGuideData | undefined, path: string) => {
    if (!isDefined(guide)) return;
    if (isDefined(guide.image)) names.push({ path: `${path}.image`, name: guide.image });
    guide.steps?.forEach((step, index) => addImages(step.images, `${path}.steps[${index}]`));
  };
  game.stages.forEach((stage, s) => {
    addGuide(stage.gameGuideData, `stages[${s}].gameGuideData`);
    stage.challenges.forEach((challenge, c) =>
      addGuide(challenge.gameGuideData, `stages[${s}].challenges[${c}].gameGuideData`),
    );
  });
  game.setupGuide?.forEach((step, index) => addImages(step.images, `setupGuide[${index}]`));
  return names;
};

/** Collects every resource path, template source and resource name a game refers to. */
function collectReferences(game: GameData): GameReferences {
  const targets = resourceTargets(game);
  const names: NameReference[] = [];
  const templates: TemplateReference[] = [];
  const problems: ResourceProblem[] = [];

  game.stylesheets?.forEach((name, index) => names.push({ path: `stylesheets[${index}]`, name }));

  if (isDefined(game.tileGraphic)) names.push({ path: "tileGraphic", name: game.tileGraphic });
  names.push(...guideResourceNames(game));

  const addFeet = (avatar: GameSceneAvatarData | undefined, path: string) => {
    const name = avatar?.feet?.imageResource;
    if (isDefined(name)) names.push({ path: `${path}.feet.imageResource`, name });
  };
  addFeet(game.modules?.avatar, "modules.avatar");

  const sounds = game.sounds;
  if (isDefined(sounds)) {
    const soundFields = [
      "openingMusicResource",
      "closingMusicResource",
      "stageOpenedSoundResource",
      "stageCompletedSoundResource",
    ] as const;
    soundFields.forEach((field) => {
      const name = sounds[field];
      if (isDefined(name)) names.push({ path: `sounds.${field}`, name });
    });
  }

  eachScene(game, (scene, scenePath, can25D) => {
    const { component } = scene;
    const componentPath = `${scenePath}.component`;
    addFeet(scene.avatar, `${scenePath}.avatar`);
    names.push(...sceneResourceNames(scene, scenePath));

    for (const layer of ["background", "interaction", "overlay"] as const) {
      const field = `${layer}Template` as const;
      const found = templateReferences(component[field], `${componentPath}.${field}`, { can25D, layer });
      if (found.target) targets.push(found.target);
      if (found.template) templates.push(found.template);
      if (found.problem) problems.push(found.problem);
    }

    if (component.type === "dialog" && isDefined(component.imageResource)) {
      names.push({ path: `${componentPath}.imageResource`, name: component.imageResource });
    }

    if (component.type === "template") return;
    component.contents.forEach((page, index) => {
      const media = page.media;
      if (!isDefined(media)) return;
      const mediaPath = `${componentPath}.contents[${index}].media`;
      names.push({ path: `${mediaPath}.resource`, name: media.resource });
      if (isDefined(media.stillImageResource)) {
        names.push({ path: `${mediaPath}.stillImageResource`, name: media.stillImageResource });
      }
      if (isDefined(media.motionImageResource)) {
        names.push({ path: `${mediaPath}.motionImageResource`, name: media.motionImageResource });
      }
    });
  });

  return { targets, names, templates, problems };
}

/** Why a URL target can't be requested, or undefined when it is a usable http(s) URL. */
export function urlProblem(target: string): string | undefined {
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return `target is not an absolute URL: ${target}`;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return `target must use http or https: ${target}`;
  }
  return undefined;
}

/** Joins a JSON path prefix with a path within it. */
const at = (prefix: string, path: string): string => (prefix === "" ? path : `${prefix}.${path}`);

/** Checks the templates' text, where it can be read: embedded, or a file that exists. */
async function checkTemplates(
  templates: TemplateReference[],
  prefix: string,
  {
    options,
    checkFile,
  }: { options: CheckOptions; checkFile: (kind: "local" | "relative", target: string) => Promise<string | undefined> },
): Promise<Pick<CheckResult, "problems" | "warnings">> {
  const result: Pick<CheckResult, "problems" | "warnings"> = { problems: [], warnings: [] };
  for (const template of templates) {
    const { content, file } = template;
    let text = content;
    if (isDefined(file) && isDefined(options.readText)) {
      const resolved = resolveTargetOnDisk(file.kind, file.target, options);
      const missing = "problem" in resolved || isDefined(await checkFile(file.kind, file.target));
      if (!missing) text = await options.readText(resolved.path);
    }
    if (!isDefined(text)) continue;
    const found = templateProblems(text, { ...template, path: at(prefix, template.path) });
    result.problems.push(...found.problems);
    result.warnings.push(...found.warnings);
  }
  return result;
}

/** Whether an existing file's contents match the checksum the data declares for it. */
async function checksumProblem(
  { kind, target, sha256 }: TargetReference,
  options: CheckOptions,
): Promise<string | undefined> {
  if (kind === "url" || !isDefined(sha256) || !isDefined(options.hashFile)) return undefined;
  const resolved = resolveTargetOnDisk(kind, target, options);
  if ("problem" in resolved) return undefined;
  const actual = await options.hashFile(resolved.path);
  return actual === sha256 ? undefined : `sha256 doesn't match ${resolved.path}: run npm run checksums`;
}

/** What checking a URL found: a problem that fails validation, or a warning that doesn't. */
export interface UrlResult {
  problem?: string;
  warning?: string;
}

// A host that answers with an error is a problem; one that can't be reached may only be offline, so it warns
export async function requestUrl(target: string, options: CheckOptions): Promise<UrlResult> {
  try {
    const response = await options.request(target);
    if (response.ok) return {};
    const statusText = hasContent(response.statusText) ? ` ${response.statusText}` : "";
    return { problem: `${target} returned ${response.status}${statusText}` };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { warning: `${target} could not be reached (${reason}); the game loads it at play time` };
  }
}

/** What would stop the whole game loading, located at the game itself. */
const wholeGameProblems = (game: GameData, prefix: string, options: CheckOptions): ResourceProblem[] =>
  (options.gameProblems?.(game) ?? []).map((message) => ({ path: prefix === "" ? "game" : prefix, message }));

/** Builds a check function that shares file and URL results, so each is only examined once. */
export function createChecker(options: CheckOptions) {
  const fileProblems = new Map<string, string | undefined>();
  const urlResults = new Map<string, UrlResult>();

  const checkFile = async (kind: "local" | "relative", target: string): Promise<string | undefined> => {
    const resolved = resolveTargetOnDisk(kind, target, options);
    if ("problem" in resolved) return resolved.problem;
    if (!fileProblems.has(resolved.path)) {
      const exists = await options.fileExists(resolved.path);
      fileProblems.set(resolved.path, exists ? undefined : `file not found: ${resolved.path}`);
    }
    return fileProblems.get(resolved.path);
  };

  const checkUrl = async (target: string): Promise<UrlResult> => {
    const invalid = urlProblem(target);
    if (isDefined(invalid) || options.skipUrls) return { problem: invalid };
    if (!urlResults.has(target)) urlResults.set(target, await requestUrl(target, options));
    return urlResults.get(target)!;
  };

  const checkOne = async (authored: GameData, prefix: string): Promise<CheckResult> => {
    const game = resolveNamedResets(authored);
    const { targets, names, templates, problems } = collectReferences(game);
    problems.push(...unknownResetNames(game).map((message) => ({ path: "", message })));
    const checked: CheckCounts = { files: 0, urls: 0, names: 0 };
    const definitions = game.resources ?? {};
    const found = problems.map((problem) => ({ ...problem, path: at(prefix, problem.path) }));
    const targetWarnings: ResourceProblem[] = [];

    for (const reference of targets) {
      const { kind } = reference;
      checked[kind === "url" ? "urls" : "files"] += 1;
      const { problem, warning } =
        kind === "url"
          ? await checkUrl(reference.target)
          : { problem: (await checkFile(kind, reference.target)) ?? (await checksumProblem(reference, options)) };
      if (isDefined(problem)) found.push({ path: at(prefix, reference.path), message: problem });
      for (const message of [warning, audioFormatWarning(reference.target)].filter(isDefined)) {
        targetWarnings.push({ path: at(prefix, reference.path), message });
      }
    }

    for (const reference of names) {
      checked.names += 1;
      if (!Object.hasOwn(definitions, reference.name)) {
        found.push({ path: at(prefix, reference.path), message: `refers to undefined resource "${reference.name}"` });
      }
    }

    const { problems: textProblems, warnings } = await checkTemplates(templates, prefix, { options, checkFile });
    const gameProblems = wholeGameProblems(authored, prefix, options);
    const styleWarnings = styleShorthandWarnings(authored).map((warning) => ({
      ...warning,
      path: at(prefix, warning.path),
    }));
    return {
      problems: [...found, ...textProblems, ...gameProblems],
      warnings: [...targetWarnings, ...warnings, ...styleWarnings],
      checked,
    };
  };

  return checkOne;
}

/** Checks one game's resource paths, template sources and resource names. */
export async function checkGame(game: GameData, options: CheckOptions): Promise<CheckResult> {
  return createChecker(options)(game, "");
}
