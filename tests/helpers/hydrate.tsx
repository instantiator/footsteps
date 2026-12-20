import { act, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { onTestFinished } from "vitest";

/**
 * Renders `prerendered` to HTML as the static build does, then hydrates it in the document with `client`, as a
 * player's browser does.
 * @returns the prerendered HTML, and the errors hydration recovered from (a mismatch is one)
 */
export async function hydratePrerendered(prerendered: ReactNode, client: ReactNode) {
  const container = document.createElement("div");
  const html = renderToString(prerendered);
  container.innerHTML = html;
  document.body.append(container);
  const recovered: unknown[] = [];
  const root = await act(async () =>
    hydrateRoot(container, client, { onRecoverableError: (error) => recovered.push(error) }),
  );
  onTestFinished(() => {
    act(() => root.unmount());
    container.remove();
  });
  return { html, recovered };
}
