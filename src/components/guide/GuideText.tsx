import { Fragment } from "react";

/** A block of a description: a paragraph's lines, or a list's items. */
type Block = { kind: "p" | "ul"; lines: string[] };

/** A description's blocks: a blank line ends one; a run of lines starting `- ` is a list. */
const blocksOf = (text: string): Block[] =>
  text.split(/\n\s*\n/).flatMap((chunk) => {
    const blocks: Block[] = [];
    for (const line of chunk.split("\n")) {
      const kind = line.startsWith("- ") ? "ul" : "p";
      const last = blocks.at(-1);
      if (last?.kind !== kind) blocks.push({ kind, lines: [] });
      blocks.at(-1)!.lines.push(kind === "ul" ? line.slice(2) : line);
    }
    return blocks;
  });

/** A guide's plain-text description, as paragraphs and bulleted lists. */
export function GuideText({ text, className }: { text: string; className?: string }) {
  return (
    <div className={className}>
      {blocksOf(text).map((block, index) =>
        block.kind === "ul" ? (
          <ul key={index}>
            {block.lines.map((line, item) => (
              <li key={item}>{line}</li>
            ))}
          </ul>
        ) : (
          <p key={index}>
            {block.lines.map((line, n) => (
              <Fragment key={n}>
                {n > 0 && <br />}
                {line}
              </Fragment>
            ))}
          </p>
        ),
      )}
    </div>
  );
}

/** Pictures, by resource name, each opening larger when clicked. Names with no resource are skipped. */
export function GuideImages({
  names,
  resources,
  onView,
}: {
  names: string[];
  resources: Record<string, string>;
  onView: (src: string) => void;
}) {
  const sources = names.flatMap((name) => (resources[name] === undefined ? [] : [{ name, src: resources[name] }]));
  if (sources.length === 0) return null;
  return (
    <div className="guide-images">
      {sources.map(({ name, src }) => (
        <button key={name} type="button" className="guide-image" title="Show larger" onClick={() => onView(src)}>
          <img src={src} alt={name} loading="lazy" />
        </button>
      ))}
    </div>
  );
}
