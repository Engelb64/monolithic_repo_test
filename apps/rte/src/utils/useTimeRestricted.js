import { useCallback, useEffect, useRef, useState } from "react";

function getAdaptiveChunk(remainingMs) {
  const minute = 60 * 1000;
  const hour = 60 * minute;
  const day = 24 * hour;

  if (remainingMs > 1 * day + 1 * minute) return day;
  if (remainingMs > 61 * minute) return hour;
  if (remainingMs > 16 * minute) return 15 * minute;
  if (remainingMs > 1 * minute) return minute;
  return remainingMs; // final short wait
}

/**
 * setSafeTimeout(cb, delayMs, options?)
 * - This schedules cb to run after delayMs from now.
 * - On each "chunk" it recomputes remaining = target - Date.now() and picks a chunk
 *   via getAdaptiveChunk(remaining)
 * - Returns an object with .clear() to cancel.
 */
function setSafeTimeout(cb, delayMs) {
  const target = Date.now() + Math.max(0, delayMs);
  let timerId = null;
  let cancelled = false;

  function step() {
    if (cancelled) return;

    const remaining = target - Date.now();

    if (remaining <= 0) {
      // Fire asynchronously on next tick to preserve async semantics
      setTimeout(() => {
        if (!cancelled) cb();
      }, 0);
      return;
    }

    // choose chunk by heuristic
    const chunk = getAdaptiveChunk(remaining);

    // If chunk equals remaining, we'll fire the step again immediately when it fires
    timerId = setTimeout(() => {
      timerId = null;
      step(); // recompute remaining & either fire or schedule next chunk
    }, chunk);
  }

  step();

  return {
    clear: () => {
      cancelled = true;
      if (timerId != null) {
        clearTimeout(timerId);
        timerId = null;
      }
    },
  };
}

/**
 * useTimeRestricted({ startDate, endDate })
 * - startDate, endDate: JS Date objects (start inclusive, end exclusive)
 *
 * Returns: isWithinTimeRange (boolean)
 */
export function useTimeRestricted({ startDate, endDate }) {
  const [isWithinTimeRange, setIsWithinTimeRange] = useState(() => {
    const now = new Date();
    return now >= startDate && now < endDate;
  });

  // refs for timer handles
  const showTimerRef = useRef(null);
  const hideTimerRef = useRef(null);
  const unmountedRef = useRef(false);

  // small helpers to clear a timer ref and null it
  const clearTimer = useCallback((ref) => {
    if (ref.current) {
      try {
        ref.current.clear();
      } catch {
        /* ignore */
      }
      // eslint-disable-next-line no-param-reassign
      ref.current = null;
    }
  }, []);

  const scheduleHideFrom = useCallback(
    (now) => {
      clearTimer(hideTimerRef);
      const remaining = Math.max(0, endDate.getTime() - now.getTime());
      hideTimerRef.current = setSafeTimeout(() => {
        if (!unmountedRef.current) setIsWithinTimeRange(false);
      }, remaining);
    },
    [endDate, clearTimer],
  );

  const scheduleAll = useCallback(() => {
    // clear previous timers
    clearTimer(showTimerRef);
    clearTimer(hideTimerRef);

    const now = new Date();

    // already past end -> ensure hidden & nothing scheduled
    if (now >= endDate) {
      setIsWithinTimeRange(false);
      return;
    }

    // within window -> show and schedule hide
    if (now >= startDate && now < endDate) {
      setIsWithinTimeRange(true);
      scheduleHideFrom(now);
      return;
    }

    // before start -> schedule show at start; when shown schedule hide
    if (now < startDate) {
      const untilStart = startDate.getTime() - now.getTime();
      showTimerRef.current = setSafeTimeout(() => {
        if (unmountedRef.current) return;
        setIsWithinTimeRange(true);
        scheduleHideFrom(new Date());
      }, untilStart);
    }
  }, [startDate, endDate, scheduleHideFrom, clearTimer]);

  useEffect(() => {
    unmountedRef.current = false;
    scheduleAll();

    function onVisibility() {
      if (document.visibilityState === "visible") {
        // user came back to tab -> re-evaluate scheduling immediately
        scheduleAll();
      }
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      unmountedRef.current = true;
      clearTimer(showTimerRef);
      clearTimer(hideTimerRef);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [scheduleAll, clearTimer]);

  return isWithinTimeRange;
}
