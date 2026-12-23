import { Children } from "react";

/**
 * Lays a scene's challenges side by side in equal-width columns. Like the rest of a scene layer, it lets the pointer
 * through, to the controls and watched elements that take it.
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
      className={className}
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
          className="challengeColumn"
        >
          {child}
        </div>
      ))}
    </div>
  );
}
