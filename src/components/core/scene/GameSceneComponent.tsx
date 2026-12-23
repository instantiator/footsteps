import type { GameSceneComponentData } from "../../../entities/data/scenes/GameSceneData";
import type { GameSceneLayerTemplates } from "../../../entities/data/scenes/GameSceneTemplateComponentData";
import { isDefined } from "../../../util/ObjectUtils";
import { triggerInteractions } from "../logic/GameRuleUtils";
import type { GameAnswerFunction } from "../Game";
import type { GameSceneRenderData } from "../logic/RenderDataUtils";
import type { SceneDomEvent } from "../logic/TemplateUtils";
import GameSceneDialogComponent from "./GameSceneDialogComponent";
import GameSceneScrollComponent from "./GameSceneScrollComponent";
import GameSceneTemplateComponent from "./GameSceneTemplateComponent";

/**
 * Which layer of a scene a component renders: `background` behind everything that stands, `interaction` among the
 * players, or `overlay` in front of them and all weather.
 */
export type LayerHint = "background" | "interaction" | "overlay";

/** Each layer's template field. */
const TEMPLATE_OF = {
  background: "backgroundTemplate",
  interaction: "interactionTemplate",
  overlay: "overlayTemplate",
} as const satisfies Record<LayerHint, keyof GameSceneLayerTemplates>;

/** Props for {@link GameSceneComponent}. */
interface GameSceneComponentProps {
  /** The scene to render, with its template data and the challenge it belongs to. */
  render: GameSceneRenderData;
  layerHint: LayerHint;
  /** Called when the player submits an answer in the scene. */
  onAnswer?: GameAnswerFunction;
  /** Called with events inside the scene's templates, for its rules. */
  onSceneEvent?: (event: SceneDomEvent) => void;
}

/** Whether a scene's rules follow the mouse entering or leaving elements. */
const followsMouse = ({ rules }: Pick<GameSceneComponentData, "rules">): boolean =>
  (rules ?? []).some(
    ({ on }) => "interact" in on && triggerInteractions(on).some((i) => i === "mouse-enter" || i === "mouse-exit"),
  );

/**
 * Renders one layer of a scene from that layer's template. A dialog or scroll draws only the layers it has templates
 * for, and its pages in its overlay, in front of its overlay template.
 */
export default function GameSceneComponent({ render, layerHint, onAnswer, onSceneEvent }: GameSceneComponentProps) {
  const component = render.component;
  const common = {
    templateData: render.templateData,
    scope: render.scope,
    run: render.run,
    onSceneEvent,
    watchPointer: followsMouse(component),
  };
  const templateSource = component[TEMPLATE_OF[layerHint]];
  const template = <GameSceneTemplateComponent {...common} templateSource={templateSource} />;
  if (component.type === "template") return template;

  // A dialog's own layers draw only what it has templates for; its pages always draw in its overlay
  const own = isDefined(templateSource) && template;
  if (layerHint !== "overlay") return own || null;

  const paged = {
    ...common,
    contents: component.contents,
    stageId: render.stageId,
    challengeId: render.challengeId,
    onAnswer,
  };
  return (
    <>
      {own}
      {component.type === "scroll" ? (
        <GameSceneScrollComponent {...paged} />
      ) : (
        <GameSceneDialogComponent
          {...paged}
          image={
            isDefined(component.imageResource) ? render.templateData.resources[component.imageResource] : undefined
          }
          margins={component.imageMargins}
        />
      )}
    </>
  );
}
