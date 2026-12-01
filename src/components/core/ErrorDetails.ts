import { isRouteErrorResponse } from "react-router";

/** What an error says about itself: a route's response, or a thrown error with its stack and cause. */
const describeError = (error: unknown): string[] => {
  if (isRouteErrorResponse(error)) {
    const data = typeof error.data === "string" ? error.data : JSON.stringify(error.data);
    return [`Response: ${error.status} ${error.statusText}`, ...(data === undefined ? [] : [`Data: ${data}`])];
  }
  if (!(error instanceof Error)) return [`Thrown: ${String(error)}`];
  return [
    `${error.name}: ${error.message}`,
    ...(error.stack === undefined ? [] : ["", error.stack]),
    ...(error.cause === undefined ? [] : ["", `Caused by: ${String(error.cause)}`]),
  ];
};

/** Everything known about an error, as text to read or paste into a bug report. */
export const errorDetails = (
  error: unknown,
  location: Pick<Location, "href" | "pathname">,
  now = new Date(),
): string => {
  const gameId = /\/game\/([^/]+)/.exec(location.pathname)?.[1];
  return [
    `URL: ${location.href}`,
    ...(gameId === undefined ? [] : [`Game: ${decodeURIComponent(gameId)}`]),
    `Time: ${now.toISOString()}`,
    `Browser: ${navigator.userAgent}`,
    "",
    ...describeError(error),
  ].join("\n");
};

/** What the player is told: a 404 is a page that isn't there, anything else is the game going wrong. */
export const headlineOf = (error: unknown): string =>
  isRouteErrorResponse(error) && error.status === 404
    ? "There's nothing at this address."
    : "Something went wrong, and the game couldn't carry on.";
