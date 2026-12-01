import { useState, type CSSProperties } from "react";
import { errorDetails, headlineOf } from "./ErrorDetails";

/** A readable column, in the app's font rather than a game's, as the game may be what failed. */
const PAGE_STYLE: CSSProperties = {
  maxWidth: "48rem",
  margin: "2rem auto",
  padding: "0 1rem",
  fontFamily: "system-ui, sans-serif",
  fontSize: "16px",
};

/**
 * A friendly page for an error no page caught: what happened in plain words, a way back to the games, and, folded
 * away, everything known about it, to copy into a bug report.
 */
export default function ErrorPage({ error }: { error: unknown }) {
  const [copied, setCopied] = useState(false);
  const details = typeof window === "undefined" ? "" : errorDetails(error, window.location);
  const copy = () =>
    void navigator.clipboard
      .writeText(details)
      .then(() => setCopied(true))
      .catch((reason: unknown) => console.warn("Could not copy the details:", reason));
  return (
    <main style={PAGE_STYLE}>
      <h1>{headlineOf(error)}</h1>
      <p>
        Going back to the games and starting again usually works: saved progress is kept.{" "}
        <a href={import.meta.env.BASE_URL}>Back to the games</a>
      </p>
      <details>
        <summary>Details, for reporting the problem</summary>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontSize: "13px" }}>{details}</pre>
        <button type="button" onClick={copy}>
          {copied ? "Copied" : "Copy details"}
        </button>
      </details>
    </main>
  );
}
