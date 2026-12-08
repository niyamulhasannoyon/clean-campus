import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  clampSplashMaxWaitMs,
  createSplashController,
  DEFAULT_SPLASH_FADE_OUT_MS,
  DEFAULT_SPLASH_MAX_WAIT_MS,
  MAX_SPLASH_MAX_WAIT_MS,
  MIN_SPLASH_MAX_WAIT_MS,
} from "@/lib/splash-lifecycle";

const ROOT_DIR = path.resolve(__dirname, "../..");

function createFrameStubs() {
  let nextId = 1;
  const callbacks = new Map<number, FrameRequestCallback>();

  const requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
    const id = nextId++;
    callbacks.set(id, cb);
    return id;
  });

  const cancelAnimationFrame = vi.fn((id: number) => {
    callbacks.delete(id);
  });

  const flushNextFrame = (timestamp = 16) => {
    const entries = [...callbacks.entries()];
    callbacks.clear();
    for (const [, cb] of entries) {
      cb(timestamp);
    }
  };

  return {
    requestAnimationFrame,
    cancelAnimationFrame,
    flushNextFrame,
    pendingCount: () => callbacks.size,
  };
}

describe("createSplashController", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("hides splash on next animation frame after markAppReady() and cancels fallback timer", () => {
    const hideSplash = vi.fn().mockResolvedValue(undefined);
    const frames = createFrameStubs();

    const controller = createSplashController({
      isNativePlatform: () => true,
      hideSplash,
      requestAnimationFrame: frames.requestAnimationFrame,
      cancelAnimationFrame: frames.cancelAnimationFrame,
    });

    controller.start();
    expect(hideSplash).not.toHaveBeenCalled();

    vi.advanceTimersByTime(400);
    controller.markAppReady();
    expect(hideSplash).not.toHaveBeenCalled();
    expect(frames.pendingCount()).toBe(1);

    frames.flushNextFrame();
    expect(hideSplash).toHaveBeenCalledTimes(1);
    expect(hideSplash).toHaveBeenCalledWith({
      fadeOutDuration: DEFAULT_SPLASH_FADE_OUT_MS,
    });
    expect(controller.hasHidden).toBe(true);

    // Advancing past the 2500ms safety ceiling must not trigger a second hide.
    vi.advanceTimersByTime(5000);
    expect(hideSplash).toHaveBeenCalledTimes(1);
  });

  it("triggers fallback timeout at 2500ms when hydration stalls and ignores later markAppReady()", () => {
    const hideSplash = vi.fn().mockResolvedValue(undefined);
    const frames = createFrameStubs();

    const controller = createSplashController({
      isNativePlatform: () => true,
      hideSplash,
      requestAnimationFrame: frames.requestAnimationFrame,
      cancelAnimationFrame: frames.cancelAnimationFrame,
    });

    controller.start();

    vi.advanceTimersByTime(2499);
    expect(hideSplash).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(hideSplash).toHaveBeenCalledTimes(1);
    expect(hideSplash).toHaveBeenCalledWith({
      fadeOutDuration: DEFAULT_SPLASH_FADE_OUT_MS,
    });

    // Later markAppReady() must be a no-op.
    controller.markAppReady();
    frames.flushNextFrame();
    expect(frames.requestAnimationFrame).not.toHaveBeenCalled();
    expect(hideSplash).toHaveBeenCalledTimes(1);
  });

  it("is strictly idempotent when markAppReady() is called 3 times rapidly", () => {
    const hideSplash = vi.fn().mockResolvedValue(undefined);
    const frames = createFrameStubs();

    const controller = createSplashController({
      isNativePlatform: () => true,
      hideSplash,
      requestAnimationFrame: frames.requestAnimationFrame,
      cancelAnimationFrame: frames.cancelAnimationFrame,
    });

    controller.start();
    controller.markAppReady();
    controller.markAppReady();
    controller.markAppReady();

    expect(frames.requestAnimationFrame).toHaveBeenCalledTimes(1);
    frames.flushNextFrame();
    controller.markAppReady();
    frames.flushNextFrame();

    expect(hideSplash).toHaveBeenCalledTimes(1);
  });

  it("is a silent no-op on non-native web browsers", () => {
    const hideSplash = vi.fn();
    const frames = createFrameStubs();
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");

    const controller = createSplashController({
      isNativePlatform: () => false,
      hideSplash,
      requestAnimationFrame: frames.requestAnimationFrame,
      cancelAnimationFrame: frames.cancelAnimationFrame,
    });

    controller.start();
    controller.markAppReady();
    frames.flushNextFrame();
    vi.advanceTimersByTime(5000);

    expect(setTimeoutSpy).not.toHaveBeenCalled();
    expect(frames.requestAnimationFrame).not.toHaveBeenCalled();
    expect(hideSplash).not.toHaveBeenCalled();
    expect(controller.hasHidden).toBe(false);
  });

  it("catches and swallows both synchronous throws and rejected Promises from hideSplash()", async () => {
    const frames = createFrameStubs();

    const syncThrowController = createSplashController({
      isNativePlatform: () => true,
      hideSplash: () => {
        throw new Error("Plugin unavailable");
      },
      requestAnimationFrame: frames.requestAnimationFrame,
      cancelAnimationFrame: frames.cancelAnimationFrame,
    });

    syncThrowController.start();
    syncThrowController.markAppReady();
    expect(() => frames.flushNextFrame()).not.toThrow();
    expect(syncThrowController.hasHidden).toBe(true);

    const rejectedController = createSplashController({
      isNativePlatform: () => true,
      hideSplash: () => Promise.reject(new Error("Older SplashScreen plugin")),
      requestAnimationFrame: frames.requestAnimationFrame,
      cancelAnimationFrame: frames.cancelAnimationFrame,
    });

    rejectedController.start();
    rejectedController.markAppReady();
    frames.flushNextFrame();
    await Promise.resolve();
    expect(rejectedController.hasHidden).toBe(true);
  });

  it("cancels pending timers and animation frames on dispose() (including StrictMode double-mount)", () => {
    const hideSplash = vi.fn().mockResolvedValue(undefined);
    const frames = createFrameStubs();

    // Simulate StrictMode mount #1 -> unmount -> mount #2
    const firstController = createSplashController({
      isNativePlatform: () => true,
      hideSplash,
      requestAnimationFrame: frames.requestAnimationFrame,
      cancelAnimationFrame: frames.cancelAnimationFrame,
    });
    firstController.start();
    firstController.markAppReady();
    firstController.dispose();

    expect(firstController.isDisposed).toBe(true);
    expect(frames.cancelAnimationFrame).toHaveBeenCalledTimes(1);
    expect(frames.pendingCount()).toBe(0);

    // Advancing timers or flushing frames after dispose must never hide.
    frames.flushNextFrame();
    vi.advanceTimersByTime(5000);
    expect(hideSplash).not.toHaveBeenCalled();

    // Mount #2 proceeds cleanly.
    const secondController = createSplashController({
      isNativePlatform: () => true,
      hideSplash,
      requestAnimationFrame: frames.requestAnimationFrame,
      cancelAnimationFrame: frames.cancelAnimationFrame,
    });
    secondController.start();
    secondController.markAppReady();
    frames.flushNextFrame();
    expect(hideSplash).toHaveBeenCalledTimes(1);
  });

  it("clamps invalid maxWaitMs values into [500, 5000] ms", () => {
    expect(clampSplashMaxWaitMs(undefined)).toBe(DEFAULT_SPLASH_MAX_WAIT_MS);
    expect(clampSplashMaxWaitMs(Number.NaN)).toBe(DEFAULT_SPLASH_MAX_WAIT_MS);
    expect(clampSplashMaxWaitMs(Number.POSITIVE_INFINITY)).toBe(
      DEFAULT_SPLASH_MAX_WAIT_MS,
    );
    expect(clampSplashMaxWaitMs(0)).toBe(MIN_SPLASH_MAX_WAIT_MS);
    expect(clampSplashMaxWaitMs(-100)).toBe(MIN_SPLASH_MAX_WAIT_MS);
    expect(clampSplashMaxWaitMs(60000)).toBe(MAX_SPLASH_MAX_WAIT_MS);
    expect(clampSplashMaxWaitMs(1800)).toBe(1800);

    const hideSplash = vi.fn().mockResolvedValue(undefined);
    const clampedLow = createSplashController({
      isNativePlatform: () => true,
      hideSplash,
      maxWaitMs: -100,
    });
    expect(clampedLow.maxWaitMs).toBe(MIN_SPLASH_MAX_WAIT_MS);
    clampedLow.start();
    vi.advanceTimersByTime(499);
    expect(hideSplash).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(hideSplash).toHaveBeenCalledTimes(1);
  });
});

describe("cold-start font & Capacitor splash configuration", () => {
  it("verifies Bengali unicode-range in app/globals.css and font preload flags in app/layout.tsx", () => {
    const globalsCss = fs.readFileSync(
      path.join(ROOT_DIR, "app/globals.css"),
      "utf8",
    );
    const layoutTsx = fs.readFileSync(
      path.join(ROOT_DIR, "app/layout.tsx"),
      "utf8",
    );
    const capacitorConfig = fs.readFileSync(
      path.join(ROOT_DIR, "capacitor.config.ts"),
      "utf8",
    );
    const offlineHtml = fs.readFileSync(
      path.join(ROOT_DIR, "capacitor-dist/index.html"),
      "utf8",
    );

    // Rule 1: SolaimanLipi remains primary --font-bengali with Bengali unicode-range
    expect(globalsCss).toContain('--font-bengali: "SolaimanLipi"');
    expect(globalsCss).toMatch(
      /font-family:\s*"SolaimanLipi"[\s\S]*?unicode-range:\s*U\+0980-09FF,\s*U\+200C-200D,\s*U\+25CC;/,
    );

    // Rule 2: preload: true ONLY on Plus_Jakarta_Sans; preload: false on IBM_Plex_Mono & Hind_Siliguri
    expect(layoutTsx).toMatch(
      /Plus_Jakarta_Sans\(\{[\s\S]*?display:\s*"swap"[\s\S]*?preload:\s*true[\s\S]*?\}\)/,
    );
    expect(layoutTsx).toMatch(
      /IBM_Plex_Mono\(\{[\s\S]*?display:\s*"swap"[\s\S]*?preload:\s*false[\s\S]*?\}\)/,
    );
    expect(layoutTsx).toMatch(
      /Hind_Siliguri\(\{[\s\S]*?display:\s*"swap"[\s\S]*?preload:\s*false[\s\S]*?\}\)/,
    );

    // Rule 7: capacitor.config.ts disables blind auto-hide while app/layout.tsx mounts NativeSplashBridge
    // and capacitor-dist/index.html retains SplashScreen.hide() for offline starts.
    expect(layoutTsx).toContain("<NativeSplashBridge />");
    expect(capacitorConfig).toMatch(/launchShowDuration:\s*0/);
    expect(capacitorConfig).toMatch(/launchAutoHide:\s*false/);
    expect(capacitorConfig).toMatch(/launchFadeOutDuration:\s*150/);
    expect(offlineHtml).toContain("SplashScreen.hide()");

    console.info(
      `[Cold-Start Summary] splashMaxWaitMs=${DEFAULT_SPLASH_MAX_WAIT_MS} (bounds=[${MIN_SPLASH_MAX_WAIT_MS}, ${MAX_SPLASH_MAX_WAIT_MS}], fadeOutMs=${DEFAULT_SPLASH_FADE_OUT_MS}) | preload: Plus_Jakarta_Sans=true, IBM_Plex_Mono=false, Hind_Siliguri=false | SolaimanLipi unicode-range=U+0980-09FF,U+200C-200D,U+25CC`,
    );
  });
});
