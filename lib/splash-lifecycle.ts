export const DEFAULT_SPLASH_MAX_WAIT_MS = 2500;
export const MIN_SPLASH_MAX_WAIT_MS = 500;
export const MAX_SPLASH_MAX_WAIT_MS = 5000;
export const DEFAULT_SPLASH_FADE_OUT_MS = 150;

export interface SplashHideOptions {
  fadeOutDuration?: number;
}

export type SplashTimerHandle = ReturnType<typeof setTimeout>;

export interface SplashControllerDeps {
  isNativePlatform: () => boolean;
  hideSplash: (options?: SplashHideOptions) => Promise<void> | void;
  maxWaitMs?: number;
  fadeOutDuration?: number;
  setTimeout?: (callback: () => void, ms: number) => SplashTimerHandle;
  clearTimeout?: (handle: SplashTimerHandle) => void;
  requestAnimationFrame?: (callback: FrameRequestCallback) => number;
  cancelAnimationFrame?: (handle: number) => void;
}

export interface SplashController {
  start: () => void;
  markAppReady: () => void;
  dispose: () => void;
  readonly maxWaitMs: number;
  readonly isDisposed: boolean;
  readonly hasHidden: boolean;
}

/**
 * Clamps the splash screen safety timeout to [500, 5000] ms,
 * falling back to 2500 ms for non-finite inputs.
 */
export function clampSplashMaxWaitMs(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return DEFAULT_SPLASH_MAX_WAIT_MS;
  }
  return Math.min(MAX_SPLASH_MAX_WAIT_MS, Math.max(MIN_SPLASH_MAX_WAIT_MS, value));
}

function resolveFadeOutDuration(value: number | undefined): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return DEFAULT_SPLASH_FADE_OUT_MS;
  }
  return value;
}

/**
 * Creates a deterministic, idempotent Capacitor SplashScreen controller.
 * - Silent no-op on non-native web browsers.
 * - Hides splash at most once, either on first-paint after markAppReady()
 *   or when the hard safety ceiling timer expires.
 * - Swallows sync/async plugin errors so app boot can never crash.
 */
export function createSplashController(
  deps: SplashControllerDeps,
): SplashController {
  const maxWaitMs = clampSplashMaxWaitMs(deps.maxWaitMs);
  const fadeOutDuration = resolveFadeOutDuration(deps.fadeOutDuration);

  const scheduleTimeout =
    deps.setTimeout ?? ((cb, ms) => globalThis.setTimeout(cb, ms));
  const cancelTimeout =
    deps.clearTimeout ?? ((handle) => globalThis.clearTimeout(handle));

  const scheduleFrame: (cb: FrameRequestCallback) => number =
    deps.requestAnimationFrame ??
    (typeof globalThis.requestAnimationFrame === "function"
      ? (cb) => globalThis.requestAnimationFrame(cb)
      : (cb) =>
          scheduleTimeout(() => cb(Date.now()), 0) as unknown as number);

  const cancelFrame: (handle: number) => void =
    deps.cancelAnimationFrame ??
    (typeof globalThis.cancelAnimationFrame === "function"
      ? (handle) => globalThis.cancelAnimationFrame(handle)
      : (handle) =>
          cancelTimeout(handle as unknown as SplashTimerHandle));

  let started = false;
  let readyScheduled = false;
  let hidden = false;
  let disposed = false;
  let fallbackTimerId: SplashTimerHandle | null = null;
  let rafId: number | null = null;

  function checkNative(): boolean {
    try {
      return Boolean(deps.isNativePlatform());
    } catch {
      return false;
    }
  }

  function clearPending(): void {
    if (fallbackTimerId !== null) {
      cancelTimeout(fallbackTimerId);
      fallbackTimerId = null;
    }
    if (rafId !== null) {
      cancelFrame(rafId);
      rafId = null;
    }
  }

  function triggerHide(): void {
    if (disposed || hidden) {
      return;
    }
    hidden = true;
    clearPending();

    try {
      const maybePromise = deps.hideSplash({ fadeOutDuration });
      if (
        maybePromise !== null &&
        typeof maybePromise === "object" &&
        typeof (maybePromise as Promise<void>).catch === "function"
      ) {
        void (maybePromise as Promise<void>).catch(() => {
          // Swallow native plugin rejection so missing/older plugins never crash boot.
        });
      }
    } catch {
      // Swallow synchronous native plugin errors.
    }
  }

  function start(): void {
    if (disposed || hidden || started) {
      return;
    }
    if (!checkNative()) {
      return;
    }

    started = true;
    fallbackTimerId = scheduleTimeout(() => {
      fallbackTimerId = null;
      triggerHide();
    }, maxWaitMs);
  }

  function markAppReady(): void {
    if (disposed || hidden || readyScheduled) {
      return;
    }
    if (!checkNative()) {
      return;
    }

    readyScheduled = true;
    rafId = scheduleFrame(() => {
      rafId = null;
      triggerHide();
    });
  }

  function dispose(): void {
    if (disposed) {
      return;
    }
    disposed = true;
    clearPending();
  }

  return {
    start,
    markAppReady,
    dispose,
    get maxWaitMs() {
      return maxWaitMs;
    },
    get isDisposed() {
      return disposed;
    },
    get hasHidden() {
      return hidden;
    },
  };
}
