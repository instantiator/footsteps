import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { UNSAFE_ErrorResponseImpl as ErrorResponse } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorDetails } from "../src/components/core/ErrorDetails";
import ErrorPage from "../src/components/core/ErrorPage";

afterEach(() => vi.restoreAllMocks());

/** A route's error response, as React Router hands a thrown 404 to an error boundary. */
const notFound = () => new ErrorResponse(404, "Not Found", "No such game");

const at = { href: "http://localhost/game/rules-demo/play?debug=true", pathname: "/game/rules-demo/play" };
const NOW = new Date("2026-12-01T10:00:00Z");

describe("errorDetails", () => {
  it("gives a thrown error's message, stack and cause, with where and when it happened", () => {
    const error = new TypeError("scene is undefined", { cause: "challenge c1 has no scene" });
    const details = errorDetails(error, at, NOW);
    expect(details).toContain("URL: http://localhost/game/rules-demo/play?debug=true");
    expect(details).toContain("Game: rules-demo");
    expect(details).toContain("Time: 2026-12-01T10:00:00.000Z");
    expect(details).toContain("TypeError: scene is undefined");
    expect(details).toContain(error.stack!);
    expect(details).toContain("Caused by: challenge c1 has no scene");
  });

  it("gives a route's response status and data", () => {
    const details = errorDetails(notFound(), { href: "http://localhost/nowhere", pathname: "/nowhere" }, NOW);
    expect(details).not.toContain("Game:");
    expect(details).toContain("Response: 404 Not Found");
    expect(details).toContain("Data: No such game");
  });

  it("describes anything else that was thrown", () => {
    expect(errorDetails("a string", at, NOW)).toContain("Thrown: a string");
  });
});

describe("ErrorPage", () => {
  it("says a missing page isn't there, rather than that something broke", () => {
    render(<ErrorPage error={notFound()} />);
    expect(screen.getByRole("heading")).toHaveTextContent("There's nothing at this address.");
  });

  it("tells the player in plain words, links back to the games, and folds the details away to copy", async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    render(<ErrorPage error={new Error("boom")} />);

    expect(screen.getByRole("heading")).toHaveTextContent("Something went wrong");
    expect(screen.getByRole("link", { name: "Back to the games" })).toBeInTheDocument();
    expect(screen.getByText("Details, for reporting the problem")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Copy details" }));
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("Error: boom"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument());
  });
});
