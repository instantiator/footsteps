import { useEffect, useRef, useState } from "react";
import { isDefined } from "../../util/ObjectUtils";

/**
 * Wake locks that refused permission. Each game screen mounts the hook again, so it isn't asked (or warned about)
 * again until the page next becomes visible, when the user may have changed their mind.
 */
const refused = new WeakSet<WakeLock>();

/**
 * Warns that a wake lock failed, and remembers a refusal. Requests already on their way when the first refusal came
 * back are refused too, and needn't say so again.
 */
const reportFailure = (wakeLock: WakeLock, error: unknown) => {
  const refusal = error instanceof DOMException && error.name === "NotAllowedError";
  if (!refusal || !refused.has(wakeLock)) console.warn("Could not keep the screen awake:", error);
  if (refusal) refused.add(wakeLock);
};

/**
 * Keeps the screen awake while `active` is true, when the page is visible and the browser supports
 * the Screen Wake Lock API. The lock is released when the page is hidden or the hook is unmounted,
 * and requested again if the browser releases it while the page is still visible.
 * @returns true once the browser has no wake lock, or refused one, so the device may sleep
 */
export const useWakeLock = (active: boolean): boolean => {
  const sentinelRef = useRef<WakeLockSentinel | null>(null);
  const [mayLapse, setMayLapse] = useState(false);

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    let requesting = false;

    const release = () => {
      const sentinel = sentinelRef.current;
      sentinelRef.current = null;
      if (isDefined(sentinel)) void sentinel.release().catch(() => {});
    };

    const request = async () => {
      if (cancelled || requesting || document.visibilityState !== "visible") return;
      const wakeLock = navigator.wakeLock;
      if (!isDefined(wakeLock) || refused.has(wakeLock)) {
        setMayLapse(true);
        return;
      }

      requesting = true;
      try {
        const sentinel = await wakeLock.request("screen");
        if (cancelled || document.visibilityState !== "visible") {
          void sentinel.release().catch(() => {});
          return;
        }
        sentinelRef.current = sentinel;
        setMayLapse(false);
        // Our own releases clear the ref first; a release the browser makes while still visible is re-requested.
        // ponytail: one request per release, add a backoff if a browser is seen releasing in a loop
        sentinel.addEventListener("release", () => {
          if (sentinelRef.current !== sentinel) return;
          sentinelRef.current = null;
          void request();
        });
      } catch (error) {
        reportFailure(wakeLock, error);
        setMayLapse(true);
      } finally {
        requesting = false;
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        if (isDefined(navigator.wakeLock)) refused.delete(navigator.wakeLock);
        if (!isDefined(sentinelRef.current)) void request();
      } else {
        release();
      }
    };

    void request();
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      release();
    };
  }, [active]);

  return active && mayLapse;
};
