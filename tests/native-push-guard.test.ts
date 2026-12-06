import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const capacitorMocks = vi.hoisted(() => ({
  isNativePlatform: vi.fn(),
  isPluginAvailable: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: capacitorMocks.isNativePlatform,
    isPluginAvailable: capacitorMocks.isPluginAvailable,
  },
}));

vi.mock("@capacitor/app", () => ({ App: {} }));
vi.mock("@capacitor/browser", () => ({ Browser: {} }));
vi.mock("@capacitor/camera", () => ({
  Camera: {},
  CameraResultType: { DataUrl: "dataUrl" },
  CameraSource: { Camera: "CAMERA", Photos: "PHOTOS", Prompt: "PROMPT" },
}));
vi.mock("@capacitor/geolocation", () => ({ Geolocation: {} }));
vi.mock("@capacitor/haptics", () => ({
  Haptics: {},
  ImpactStyle: { Light: "LIGHT", Medium: "MEDIUM", Heavy: "HEAVY" },
  NotificationType: { Success: "SUCCESS", Warning: "WARNING", Error: "ERROR" },
}));
vi.mock("@capacitor/keyboard", () => ({
  Keyboard: {},
  KeyboardStyle: { Light: "LIGHT", Dark: "DARK" },
}));
vi.mock("@capacitor/preferences", () => ({ Preferences: {} }));
vi.mock("@capacitor/splash-screen", () => ({ SplashScreen: {} }));
vi.mock("@capacitor/status-bar", () => ({
  StatusBar: {},
  Style: { Light: "LIGHT", Dark: "DARK" },
}));

import { hasNativePluginMethod, isNativePushConfigured } from "@/lib/native";

const originalWindow = globalThis.window;

function setMockWindowCapacitor(capacitorValue: unknown) {
  Object.defineProperty(globalThis, "window", {
    value: { Capacitor: capacitorValue },
    configurable: true,
    writable: true,
  });
}

describe("native push availability guards", () => {
  beforeEach(() => {
    capacitorMocks.isNativePlatform.mockReturnValue(true);
    capacitorMocks.isPluginAvailable.mockReturnValue(true);
  });

  afterEach(() => {
    vi.clearAllMocks();
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      Object.defineProperty(globalThis, "window", {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });

  it("returns false on web platforms", async () => {
    capacitorMocks.isNativePlatform.mockReturnValue(false);
    setMockWindowCapacitor({});
    await expect(isNativePushConfigured()).resolves.toBe(false);
  });

  it("returns false when PushNotifications plugin is unavailable", async () => {
    capacitorMocks.isPluginAvailable.mockReturnValue(false);
    setMockWindowCapacitor({});
    await expect(isNativePushConfigured()).resolves.toBe(false);
  });

  it("returns false for legacy native builds (<= v1.2.10) lacking PushNotifications.isConfigured", async () => {
    const isConfiguredSpy = vi.fn();
    setMockWindowCapacitor({
      PluginHeaders: [
        {
          name: "PushNotifications",
          methods: [{ name: "register" }, { name: "createChannel" }],
        },
      ],
      Plugins: {
        PushNotifications: {
          isConfigured: isConfiguredSpy,
        },
      },
    });

    expect(hasNativePluginMethod("PushNotifications", "isConfigured")).toBe(false);
    await expect(isNativePushConfigured()).resolves.toBe(false);
    expect(isConfiguredSpy).not.toHaveBeenCalled();
  });

  it("returns false when SafePushNotificationsPlugin reports Firebase is unconfigured", async () => {
    const isConfiguredSpy = vi.fn().mockResolvedValue({
      configured: false,
      reason: "MISSING_GOOGLE_SERVICES",
    });
    setMockWindowCapacitor({
      PluginHeaders: [
        {
          name: "PushNotifications",
          methods: [{ name: "isConfigured" }, { name: "register" }],
        },
      ],
      Plugins: {
        PushNotifications: {
          isConfigured: isConfiguredSpy,
        },
      },
    });

    expect(hasNativePluginMethod("PushNotifications", "isConfigured")).toBe(true);
    await expect(isNativePushConfigured()).resolves.toBe(false);
    expect(isConfiguredSpy).toHaveBeenCalledTimes(1);
  });

  it("returns true when SafePushNotificationsPlugin reports Firebase is configured", async () => {
    const isConfiguredSpy = vi.fn().mockResolvedValue({ configured: true });
    setMockWindowCapacitor({
      PluginHeaders: [
        {
          name: "PushNotifications",
          methods: [{ name: "isConfigured" }, { name: "register" }],
        },
      ],
      Plugins: {
        PushNotifications: {
          isConfigured: isConfiguredSpy,
        },
      },
    });

    await expect(isNativePushConfigured()).resolves.toBe(true);
    expect(isConfiguredSpy).toHaveBeenCalledTimes(1);
  });

  it("returns false safely if native isConfigured() rejects", async () => {
    const isConfiguredSpy = vi.fn().mockRejectedValue(new Error("Bridge unavailable"));
    setMockWindowCapacitor({
      PluginHeaders: [
        {
          name: "PushNotifications",
          methods: [{ name: "isConfigured" }, { name: "register" }],
        },
      ],
      Plugins: {
        PushNotifications: {
          isConfigured: isConfiguredSpy,
        },
      },
    });

    await expect(isNativePushConfigured()).resolves.toBe(false);
  });
});
