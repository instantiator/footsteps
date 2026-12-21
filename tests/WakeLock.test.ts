import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWakeLock } from "../src/components/core/WakeLockHook";
import { FakeWakeLockSentinel, stubNoWakeLock, stubVisibility, stubWakeLock } from "./helpers/wakeLock";

const restores: (() => void)[] = [];

const wakeLock = (impl?: () => Promise<WakeLockSentinel>) => {
  const stub = stubWakeLock(impl);
  restores.push(stub.restore);
  return stub;
};

const visibility = () => {
  const stub = stubVisibility();
  restores.push(stub.restore);
  return stub;
};

afterEach(() => {
  restores.forEach((restore) => restore());
  restores.length = 0;
  vi.restoreAllMocks();
});

const renderWakeLock = (initialActive = true) =>
  renderHook(({ active }: { active: boolean }) => useWakeLock(active), { initialProps: { active: initialActive } });

describe("useWakeLock", () => {
  it("requests a screen wake lock when active and visible", async () => {
    const { request } = wakeLock();
    renderWakeLock();

    await waitFor(() => expect(request).toHaveBeenCalledWith("screen"));
  });

  it("does not request a wake lock when inactive", async () => {
    const { request } = wakeLock();
    renderWakeLock(false);

    await Promise.resolve();
    expect(request).not.toHaveBeenCalled();
  });

  it("releases the wake lock when it becomes inactive", async () => {
    const sentinel = new FakeWakeLockSentinel();
    const { request } = wakeLock(async () => sentinel);
    const { rerender } = renderWakeLock();
    await waitFor(() => expect(request).toHaveBeenCalled());

    rerender({ active: false });

    await waitFor(() => expect(sentinel.released).toBe(true));
    expect(request).toHaveBeenCalledTimes(1); // releasing it ourselves doesn't ask again
  });

  it("asks again when the browser releases the lock while the page is still visible", async () => {
    const sentinels = [new FakeWakeLockSentinel(), new FakeWakeLockSentinel()];
    const { request } = wakeLock(async () => sentinels[request.mock.calls.length - 1]);
    renderWakeLock();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));

    await act(() => sentinels[0].release()); // as a browser does, eg. in battery saver

    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  });

  it("releases the wake lock when unmounted", async () => {
    const sentinel = new FakeWakeLockSentinel();
    const { request } = wakeLock(async () => sentinel);
    const { unmount } = renderWakeLock();
    await waitFor(() => expect(request).toHaveBeenCalled());

    unmount();

    await waitFor(() => expect(sentinel.released).toBe(true));
  });

  it("releases when the page is hidden and reacquires when it is visible again", async () => {
    const visibilityStub = visibility();
    const first = new FakeWakeLockSentinel();
    const second = new FakeWakeLockSentinel();
    const queue = [first, second];
    const { request } = wakeLock(async () => queue.shift() ?? new FakeWakeLockSentinel());
    renderWakeLock();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(1));

    act(() => {
      visibilityStub.set("hidden");
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(first.released).toBe(true));

    act(() => {
      visibilityStub.set("visible");
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(second.released).toBe(false);
  });

  it("does not request a wake lock while the page is hidden", async () => {
    const visibilityStub = visibility();
    visibilityStub.set("hidden");
    const { request } = wakeLock();
    renderWakeLock();

    await Promise.resolve();
    expect(request).not.toHaveBeenCalled();
  });

  it("says the device may sleep when the browser has no Screen Wake Lock API", async () => {
    const restore = stubNoWakeLock();
    restores.push(restore);

    const { result } = renderWakeLock();

    await waitFor(() => expect(result.current).toBe(true));
  });

  it("warns rather than failing when the browser refuses the wake lock, and says the device may sleep", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    wakeLock(async () => {
      throw new Error("NotAllowedError");
    });
    const { result } = renderWakeLock();

    await waitFor(() => expect(warn).toHaveBeenCalled());
    expect(result.current).toBe(true);
  });

  it("asks and warns only once after a refusal, until the page is visible again", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const visibilityStub = visibility();
    const { request } = wakeLock(async () => {
      throw new DOMException("Wake Lock permission request denied", "NotAllowedError");
    });
    const first = renderWakeLock();
    await waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
    first.unmount();

    const second = renderWakeLock();
    await waitFor(() => expect(second.result.current).toBe(true)); // the notice still shows
    expect(request).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);

    act(() => {
      visibilityStub.set("visible");
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(warn).toHaveBeenCalledTimes(2));
  });

  it("warns once when two screens are refused at the same time", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { request } = wakeLock(async () => {
      throw new DOMException("Wake Lock permission request denied", "NotAllowedError");
    });
    renderWakeLock();
    renderWakeLock();

    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(warn).toHaveBeenCalled());
    await Promise.resolve();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("keeps asking after an error other than a refusal", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { request } = wakeLock(async () => {
      throw new DOMException("not now", "AbortError");
    });
    renderWakeLock().unmount();
    await waitFor(() => expect(warn).toHaveBeenCalledTimes(1));

    renderWakeLock();
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(warn).toHaveBeenCalledTimes(2));
  });

  it("says nothing while it holds the lock", async () => {
    const stub = wakeLock();
    const { result } = renderWakeLock();
    await waitFor(() => expect(stub.request).toHaveBeenCalled());
    expect(result.current).toBe(false);
  });

  it("says nothing while inactive, even without the API", async () => {
    restores.push(stubNoWakeLock());
    const { result } = renderWakeLock(false);
    await Promise.resolve();
    expect(result.current).toBe(false);
  });
});
