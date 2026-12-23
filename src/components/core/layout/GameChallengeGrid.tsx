import { Children } from "react";

/**
 * Lays a scene's challenges side by side in equal-width columns. Pointer events pass through the grid
 * and its columns; only what the scenes' templates draw takes them.
 */
export default function GameChallengeGrid({
  className,
  style,
  layer,
  layerHint,
  children,
}: {
  className?: string;
  style?: React.CSSProperties;
  /** The scene (overview, stage or challenges) the grid holds; used to build element ids. */
  layer: string;
  /** The layer (background, interaction or overlay) the grid is in; used to build element ids. */
  layerHint: string;
  children: React.ReactNode;
}) {
  return (
    <div
      id={`${layer}-${layerHint}-grid`}
      key={`${layer}-${layerHint}-grid`}
      className={[className, "noClicks"].filter(Boolean).join(" ")}
      style={{
        ...style,
        display: "flex",
        flexDirection: "row",
        justifyContent: "stretch",
        alignItems: "stretch",
      }}
    >
      {Children.map(children, (child, index) => (
        <div
          id={`${layer}-${layerHint}-grid-child-${index}`}
          key={`${layer}-${layerHint}-grid-child-${index}`}
          style={{ flexGrow: 1, flexShrink: 1, flexBasis: 0 }}
          className="noClicks challengeColumn"
        >
          {child}
        </div>
      ))}
    </div>
  );
}
