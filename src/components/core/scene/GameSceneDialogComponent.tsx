import ArrowCircleLeftTwoToneIcon from "@mui/icons-material/ArrowCircleLeftTwoTone";
import ArrowCircleRightTwoToneIcon from "@mui/icons-material/ArrowCircleRightTwoTone";
import { useState, type CSSProperties } from "react";
import type {
  GameSceneDialogMargins,
  GameScenePageData,
} from "../../../entities/data/scenes/GameSceneDialogComponentData";
import type { GameSceneTemplateSourceData } from "../../../entities/data/scenes/GameSceneTemplateComponentData";
import type { GameChallengeId } from "../../../entities/data/GameChallengeData";
import type { GameStageId } from "../../../entities/data/GameStageData";
import { isDefined } from "../../../util/ObjectUtils";
import type { GameAnswerFunction } from "../Game";
import type { GameTemplateData } from "../logic/RenderDataUtils";
import { parseLines } from "../logic/TemplateUtils";
import GameAudioComponent from "./GameAudioComponent";
import type { SceneDomEvent } from "../logic/TemplateUtils";
import GameSceneTemplateComponent from "./GameSceneTemplateComponent";
import GameTextInputComponent, { type GameTextInputComponentProps } from "./GameTextInputComponent";
import { DIALOG_CONTAINER_CLASS, SCENE_FRAME_CLASS } from "../effects/EffectTargets";
import useImageAspectRatio from "./ImageAspectRatioHook";

/** One of a dialog's two templates: the paper (its scene's background) or the text (its foreground). */
export interface DialogPart {
  /** Overrides the default template: nothing on the paper, and the page's text one paragraph per line. */
  templateSource?: GameSceneTemplateSourceData;
  /** Style for the template's container: the image, or the text column. */
  containerStyle?: CSSProperties;
  /** Style for the rendered template. */
  templateStyle?: CSSProperties;
}

/** Props for {@link GameSceneDialogComponent}. */
export interface GameSceneDialogComponentProps {
  /** URL of the background image. Without one, the dialog fills its scene. */
  image?: string;
  /** Where the text sits on the image. */
  margins?: GameSceneDialogMargins;
  /** The paper: the image, under the scene's background template and styles. */
  paper?: DialogPart;
  /** The text column: the scene's foreground template and styles, over the paper. */
  text?: DialogPart;
  /** Extra template data, which takes precedence over the page's `text` and `lines`. */
  templateData?: GameTemplateData;
  /** The pages of text, with their optional audio and answer input. */
  contents: GameScenePageData[];
  /** Stage of the challenge that answers are submitted to. */
  stageId?: GameStageId;
  /** Challenge that answers are submitted to. */
  challengeId?: GameChallengeId;
  /** Called when the player submits an answer on a page. */
  onAnswer?: GameAnswerFunction;
  /** Identifies the scene, so camera rules can find its elements. */
  scope?: string;
  /** Which run of the scene this is; a new one rebuilds its template. */
  run?: number;
  /** Called with events inside the dialog's template, for the scene's rules. */
  onSceneEvent?: (event: SceneDomEvent) => void;
  /** Whether the scene's rules follow the mouse entering and leaving elements, even while it is still. */
  watchPointer?: boolean;
}

/** The default templates: nothing on the paper (just the image), and the text line by line. */
const DEFAULT_PAPER: GameSceneTemplateSourceData = { sourceType: "embedded", content: "<!-- dialog -->" };
const DEFAULT_TEXT: GameSceneTemplateSourceData = {
  sourceType: "embedded",
  content: "{{#lines}}<p>{{.}}</p>{{/lines}}",
};

/** Fills the scene, and centres the frame in it. The scene's size is the container for `cq*` units. */
const OUTER_STYLE: CSSProperties = {
  width: "100%",
  height: "100%",
  containerType: "size",
  display: "grid",
  placeItems: "center",
};

/**
 * The image's box: the largest of its aspect ratio that fits the scene, whether that means scaling the
 * image up or down. Until the ratio is known (or with no image), it fills the scene.
 */
const frameStyle = (ratio: number | undefined): CSSProperties =>
  isDefined(ratio)
    ? { position: "relative", aspectRatio: ratio, width: `min(100cqw, calc(100cqh * ${ratio}))` }
    : { position: "relative", width: "100%", height: "100%" };

/** The text column, inset from the frame's edges by the margins. Its text scrolls; see {@link SCROLLING_TEXT_STYLE}. */
const textColumnStyle = ({
  top = "0",
  right = "0",
  bottom = "0",
  left = "0",
}: GameSceneDialogMargins = {}): CSSProperties => ({
  position: "absolute",
  top,
  right,
  bottom,
  left,
  width: "auto",
  height: "auto",
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  overflow: "hidden",
});

/** The page text takes the column's spare height and scrolls within it, so the page controls stay in view below it. */
const SCROLLING_TEXT_STYLE: CSSProperties = { flex: "1 1 auto", minHeight: 0, width: "100%", overflowY: "auto" };

/** The paper: the image itself, stretched over the frame it sized. */
const paperStyle = (image: string | undefined, containerStyle: CSSProperties | undefined): CSSProperties => ({
  ...(isDefined(image) && { backgroundImage: `url(${image})`, backgroundSize: "100% 100%" }),
  ...containerStyle,
});

/** Spreads the previous and next arrows to either side. */
const NAVIGATION_STYLE: CSSProperties = {
  width: "100%",
  display: "flex",
  flexDirection: "row",
  justifyContent: "space-between",
  alignItems: "center",
  marginTop: "5%",
  marginBottom: "5%",
  paddingLeft: "2%",
  paddingRight: "2%",
};

/**
 * Arrows to page back and forward through a dialog's contents, with spacers where there's no page. A camera player
 * presses one by holding a hand over it (`data-camera-press`).
 */
export function PageNavigation({ onRetreat, onAdvance }: { onRetreat?: () => void; onAdvance?: () => void }) {
  if (!onRetreat && !onAdvance) return null;
  return (
    <div style={NAVIGATION_STYLE}>
      {onRetreat ? (
        <button type="button" className="plain-button" onClick={onRetreat} aria-label="Previous page" data-camera-press>
          <ArrowCircleLeftTwoToneIcon style={{ fontSize: "3em" }} />
        </button>
      ) : (
        <div style={{ width: "3em" }}></div>
      )}
      {onAdvance ? (
        <button type="button" className="plain-button" onClick={onAdvance} aria-label="Next page" data-camera-press>
          <ArrowCircleRightTwoToneIcon style={{ fontSize: "3em" }} />
        </button>
      ) : (
        <div style={{ width: "3em" }}></div>
      )}
    </div>
  );
}

/** Props for {@link PageControls}. */
interface PageControlsProps {
  /** The current page, if there is one. */
  content: GameScenePageData | undefined;
  /** What the page's answer input needs to submit answers. */
  input: Pick<GameTextInputComponentProps, "stageId" | "challengeId" | "solved" | "setSolved" | "onAnswer">;
  /** Goes back a page; undefined on the first page. */
  onRetreat?: () => void;
  /** Goes on a page; undefined on the last page. */
  onAdvance?: () => void;
}

/** The current page's audio and answer input (if it has them), and the page navigation. */
function PageControls({ content, input, onRetreat, onAdvance }: PageControlsProps) {
  return (
    <>
      {content?.media?.type === "audio" && (
        <GameAudioComponent audioStyle={{ margin: "10px", opacity: 0.25 }} media={content.media} controls={true} />
      )}
      {content?.showInput && <GameTextInputComponent {...input} autoSubmit={true} label={content.label} />}
      <PageNavigation onRetreat={onRetreat} onAdvance={onAdvance} />
    </>
  );
}

/**
 * Pages of text on a background image, optionally with audio and an answer input on each page. The image
 * scales to fit the scene, and the text stays within its margins. The paper and the text are drawn together, in the
 * scene's foreground, so nothing (such as a player) comes between them.
 */
export default function GameSceneDialogComponent({
  image,
  margins,
  paper = {},
  text = {},
  templateData,
  contents,
  stageId,
  challengeId,
  onAnswer,
  scope,
  run,
  onSceneEvent,
  watchPointer,
}: GameSceneDialogComponentProps) {
  const [solved, setSolved] = useState<boolean>(false);
  const [contentIndex, setContentIndex] = useState<number>(0);
  const ratio = useImageAspectRatio(image);
  const content: GameScenePageData | undefined = contents[contentIndex];
  const shared = {
    templateData: { text: content?.text, lines: parseLines(content?.text), ...templateData },
    scope,
    run,
    onSceneEvent,
    watchPointer,
  };

  return (
    <div className={DIALOG_CONTAINER_CLASS} style={OUTER_STYLE}>
      <div className={SCENE_FRAME_CLASS} style={frameStyle(ratio)}>
        <GameSceneTemplateComponent
          templateSource={paper.templateSource ?? DEFAULT_PAPER}
          containerStyle={paperStyle(image, paper.containerStyle)}
          templateStyle={paper.templateStyle}
          {...shared}
        />
        <GameSceneTemplateComponent
          templateSource={text.templateSource ?? DEFAULT_TEXT}
          containerStyle={{ ...textColumnStyle(margins), ...text.containerStyle }}
          templateStyle={{ ...SCROLLING_TEXT_STYLE, ...text.templateStyle }}
          {...shared}
        >
          <PageControls
            content={content}
            input={{ stageId, challengeId, solved, setSolved, onAnswer }}
            onRetreat={contentIndex > 0 ? () => setContentIndex(contentIndex - 1) : undefined}
            onAdvance={contentIndex < contents.length - 1 ? () => setContentIndex(contentIndex + 1) : undefined}
          />
        </GameSceneTemplateComponent>
      </div>
    </div>
  );
}
