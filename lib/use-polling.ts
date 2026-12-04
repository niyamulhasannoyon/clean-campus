"use client";

import { useEffect, useRef } from "react";

/**
 * Runs a lightweight foreground poll every `intervalMs` (default 15s) only while
 * the document is visible, and triggers a catch-up refresh when returning to the tab.
 */
export function useForegroundPolling(
  callback: () => Promise<void> | void,
  intervalMs = 15_000,
  enabled = true,
) {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    if (!enabled || typeof document === "undefined") return;

    let lastPollAt = Date.now();
    let timerId: number | null = null;

    const runPoll = () => {
      if (document.visibilityState !== "visible") return;
      lastPollAt = Date.now();
      void callbackRef.current();
    };

    const startTimer = () => {
      if (timerId !== null) window.clearInterval(timerId);
      timerId = window.setInterval(runPoll, intervalMs);
    };

    const stopTimer = () => {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        if (Date.now() - lastPollAt >= intervalMs) {
          runPoll();
        }
        startTimer();
      } else {
        stopTimer();
      }
    };

    if (document.visibilityState === "visible") {
      startTimer();
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      stopTimer();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [intervalMs, enabled]);
}
