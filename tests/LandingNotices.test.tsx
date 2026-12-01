import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LandingNotices from "../src/components/landing/LandingNotices";
import WakeLockNotice from "../src/components/core/WakeLockNotice";
import { stubNoWakeLock } from "./helpers/wakeLock";

afterEach(() => vi.restoreAllMocks());

describe("LandingNotices", () => {
  it("reminds every player to plug in, and warns only while offline", () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    render(<LandingNotices />);
    expect(screen.getByText(/Plug the device in/)).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();

    online.mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event("offline")));
    expect(screen.getByRole("alert")).toHaveTextContent("You're offline");

    online.mockReturnValue(true);
    act(() => void window.dispatchEvent(new Event("online")));
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("WakeLockNotice", () => {
  it("tells the player the device may sleep, until they dismiss it", async () => {
    const restore = stubNoWakeLock();
    try {
      render(<WakeLockNotice active />);
      expect(await screen.findByRole("status")).toHaveTextContent("may go to sleep");
      act(() => screen.getByRole("button", { name: "Dismiss" }).click());
      expect(screen.queryByRole("status")).toBeNull();
    } finally {
      restore();
    }
  });
});
