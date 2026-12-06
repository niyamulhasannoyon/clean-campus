"use client";

import { App } from "@capacitor/app";
import { Browser } from "@capacitor/browser";
import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { Keyboard, KeyboardStyle } from "@capacitor/keyboard";
import { Preferences } from "@capacitor/preferences";
import { SplashScreen } from "@capacitor/splash-screen";
import { StatusBar, Style } from "@capacitor/status-bar";

const TOKEN_STORAGE_KEY = "cleancampus_auth_token";
const PUSH_TOKEN_STORAGE_KEY = "cleancampus_push_token";
const THEME_STORAGE_KEY = "cleancampus_theme";
const LANG_STORAGE_KEY = "cleancampus_lang";

export interface GeoCoordinates {
  lat: number;
  lng: number;
}

export function isNativePlatform(): boolean {
  return Capacitor.isNativePlatform();
}

interface CapacitorPluginMethodHeader {
  name?: string;
}

interface CapacitorPluginHeader {
  name?: string;
  methods?: CapacitorPluginMethodHeader[];
}

interface CapacitorRuntimeGlobal {
  PluginHeaders?: CapacitorPluginHeader[];
  Plugins?: {
    PushNotifications?: {
      isConfigured?: () => Promise<{ configured?: boolean; reason?: string }>;
    };
  };
}

function getCapacitorRuntimeGlobal(): CapacitorRuntimeGlobal | null {
  if (typeof window === "undefined") return null;
  return (
    (window as unknown as { Capacitor?: CapacitorRuntimeGlobal }).Capacitor ??
    null
  );
}

/**
 * Checks Capacitor's injected PluginHeaders metadata so older native binaries
 * never have unimplemented native methods invoked across the bridge.
 */
export function hasNativePluginMethod(
  pluginName: string,
  methodName: string,
): boolean {
  const headers = getCapacitorRuntimeGlobal()?.PluginHeaders;
  if (!Array.isArray(headers)) return false;
  const pluginHeader = headers.find((header) => header?.name === pluginName);
  if (!pluginHeader || !Array.isArray(pluginHeader.methods)) return false;
  return pluginHeader.methods.some((method) => method?.name === methodName);
}

/**
 * Returns true only when the native shell exposes SafePushNotificationsPlugin
 * and reports that Firebase Cloud Messaging is configured for this build.
 */
export async function isNativePushConfigured(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false;
  if (!Capacitor.isPluginAvailable("PushNotifications")) return false;

  // Legacy builds (<= v1.2.10) lack SafePushNotificationsPlugin.isConfigured()
  // and crash natively if PushNotifications.register() runs without google-services.json.
  if (!hasNativePluginMethod("PushNotifications", "isConfigured")) {
    return false;
  }

  const pushPlugin = getCapacitorRuntimeGlobal()?.Plugins?.PushNotifications;
  if (typeof pushPlugin?.isConfigured !== "function") {
    return false;
  }

  try {
    const result = await pushPlugin.isConfigured();
    return Boolean(result?.configured);
  } catch {
    return false;
  }
}

export async function syncNativeStatusBar(theme: "light" | "dark"): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  const isDark = theme === "dark";
  try {
    await StatusBar.setOverlaysWebView({ overlay: false });
    await StatusBar.setStyle({ style: isDark ? Style.Dark : Style.Light });
    await StatusBar.setBackgroundColor({
      color: isDark ? "#0E1210" : "#F6F4EE",
    });
  } catch {
    // Ignore on unsupported platforms
  }
}

export async function syncNativeTheme(theme: "light" | "dark"): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  await syncNativeStatusBar(theme);

  const isDark = theme === "dark";
  try {
    await Keyboard.setStyle({
      style: isDark ? KeyboardStyle.Dark : KeyboardStyle.Light,
    });
  } catch {
    // Ignore on unsupported platforms
  }
}

export async function initNativeShell(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;

  let storedTheme: "light" | "dark" = "light";
  try {
    if (typeof window !== "undefined") {
      storedTheme =
        window.localStorage.getItem(THEME_STORAGE_KEY) === "dark"
          ? "dark"
          : "light";
    }
  } catch {
    storedTheme = "light";
  }

  await syncNativeTheme(storedTheme);

  try {
    await SplashScreen.hide();
  } catch {
    // Ignore if already hidden
  }
}

export async function saveAuthToken(token: string | null): Promise<void> {
  try {
    if (!token) {
      await clearAuthToken();
      return;
    }
    if (Capacitor.isNativePlatform()) {
      // Store tokens exclusively in Capacitor Preferences on native devices
      await Preferences.set({ key: TOKEN_STORAGE_KEY, value: token });
      return;
    }
    if (typeof window !== "undefined") {
      window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Ignore storage failures
  }
}

export async function getAuthToken(): Promise<string | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { value } = await Preferences.get({ key: TOKEN_STORAGE_KEY });
      return value ?? null;
    }
    if (typeof window !== "undefined") {
      return window.localStorage.getItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    return null;
  }
  return null;
}

export async function clearAuthToken(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Preferences.remove({ key: TOKEN_STORAGE_KEY });
      return;
    }
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export async function savePushToken(token: string | null): Promise<void> {
  try {
    if (!token) {
      await clearPushToken();
      return;
    }
    if (Capacitor.isNativePlatform()) {
      await Preferences.set({ key: PUSH_TOKEN_STORAGE_KEY, value: token });
      return;
    }
    if (typeof window !== "undefined") {
      window.localStorage.setItem(PUSH_TOKEN_STORAGE_KEY, token);
    }
  } catch {
    // Ignore storage failures
  }
}

export async function getPushToken(): Promise<string | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { value } = await Preferences.get({ key: PUSH_TOKEN_STORAGE_KEY });
      return value ?? null;
    }
    if (typeof window !== "undefined") {
      return window.localStorage.getItem(PUSH_TOKEN_STORAGE_KEY);
    }
  } catch {
    return null;
  }
  return null;
}

export async function clearPushToken(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      await Preferences.remove({ key: PUSH_TOKEN_STORAGE_KEY });
      return;
    }
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(PUSH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore cleanup errors
  }
}

export async function triggerHaptic(
  type: "light" | "medium" | "heavy" | "success" | "warning" | "error" = "light",
): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) {
      if (type === "success") {
        await Haptics.notification({ type: NotificationType.Success });
      } else if (type === "warning") {
        await Haptics.notification({ type: NotificationType.Warning });
      } else if (type === "error") {
        await Haptics.notification({ type: NotificationType.Error });
      } else if (type === "heavy") {
        await Haptics.impact({ style: ImpactStyle.Heavy });
      } else if (type === "medium") {
        await Haptics.impact({ style: ImpactStyle.Medium });
      } else {
        await Haptics.impact({ style: ImpactStyle.Light });
      }
      return;
    }

    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      const duration = type === "success" || type === "heavy" ? 28 : 14;
      navigator.vibrate(duration);
    }
  } catch {
    // Haptics are best-effort
  }
}

export function registerBackButtonListener(
  onBack: (canGoBack: boolean) => boolean | void,
): () => void {
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
    return () => {};
  }

  let removed = false;
  const handlePromise = App.addListener("backButton", ({ canGoBack }) => {
    const handled = onBack(canGoBack);
    if (handled) return;
    if (canGoBack && typeof window !== "undefined") {
      window.history.back();
    } else {
      void App.exitApp();
    }
  });

  return () => {
    if (removed) return;
    removed = true;
    void handlePromise
      .then((handle) => handle.remove())
      .catch(() => {});
  };
}

export async function getCurrentLocation(): Promise<GeoCoordinates> {
  if (Capacitor.isNativePlatform()) {
    const permissions = await Geolocation.requestPermissions();
    if (
      permissions.location !== "granted" &&
      permissions.coarseLocation !== "granted"
    ) {
      throw new Error("Location permission was denied.");
    }
    const position = await Geolocation.getCurrentPosition({
      enableHighAccuracy: true,
      timeout: 12000,
    });
    return {
      lat: Math.round(position.coords.latitude * 100000) / 100000,
      lng: Math.round(position.coords.longitude * 100000) / 100000,
    };
  }

  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    throw new Error("Geolocation is not supported on this device.");
  }

  return new Promise<GeoCoordinates>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          lat: Math.round(position.coords.latitude * 100000) / 100000,
          lng: Math.round(position.coords.longitude * 100000) / 100000,
        });
      },
      (err) => {
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Location permission denied. Enter your area manually."
              : "Unable to read GPS location right now.",
          ),
        );
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  });
}

async function compressDataUrlToBlob(
  dataUrl: string,
  maxDim = 1080,
  quality = 0.78,
): Promise<Blob> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Invalid image data."));
    image.src = dataUrl;
  });

  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas image processing is unavailable.");
  }

  ctx.drawImage(img, 0, 0, width, height);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Failed to encode compressed image."));
        }
      },
      "image/jpeg",
      quality,
    );
  });
}

export async function compressImageDataUrl(
  dataUrl: string,
  maxDim = 960,
  quality = 0.75,
): Promise<string> {
  const blob = await compressDataUrlToBlob(dataUrl, maxDim, quality);
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read compressed image."));
    reader.readAsDataURL(blob);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

export async function compressImageFile(
  file: File,
  maxDim = 960,
  quality = 0.75,
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Select a valid image file (JPG, PNG, or WebP).");
  }
  const dataUrl = await readFileAsDataUrl(file);
  return compressImageDataUrl(dataUrl, maxDim, quality);
}

export async function compressImageFileToBlob(
  file: File,
  maxDim = 1080,
  quality = 0.78,
): Promise<{ file: File; thumb: File }> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Select a valid image file (JPG, PNG, or WebP).");
  }
  const dataUrl = await readFileAsDataUrl(file);
  const [mainBlob, thumbBlob] = await Promise.all([
    compressDataUrlToBlob(dataUrl, maxDim, quality),
    compressDataUrlToBlob(dataUrl, 360, 0.68),
  ]);
  return {
    file: new File([mainBlob], "photo.jpg", { type: "image/jpeg" }),
    thumb: new File([thumbBlob], "thumb.jpg", { type: "image/jpeg" }),
  };
}

/**
 * Captures or selects a compressed photo File pair (main + thumbnail)
 * via Capacitor Camera on native Android, or file picker on web.
 */
export async function captureCompressedPhotoFiles(
  mode: "camera" | "gallery" | "prompt" = "prompt",
  maxDim = 1080,
  quality = 0.78,
): Promise<{ file: File; thumb: File } | null> {
  if (Capacitor.isNativePlatform()) {
    const permissions = await Camera.requestPermissions({
      permissions: ["camera", "photos"],
    });
    if (
      mode === "camera" &&
      permissions.camera !== "granted" &&
      permissions.camera !== "limited"
    ) {
      throw new Error("Camera permission was denied.");
    }
    if (
      mode === "gallery" &&
      permissions.photos !== "granted" &&
      permissions.photos !== "limited"
    ) {
      throw new Error("Photo library permission was denied.");
    }

    const source =
      mode === "camera"
        ? CameraSource.Camera
        : mode === "gallery"
          ? CameraSource.Photos
          : CameraSource.Prompt;

    try {
      const photo = await Camera.getPhoto({
        quality: Math.round(quality * 100),
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source,
        width: maxDim,
        height: maxDim,
        correctOrientation: true,
      });

      if (!photo.dataUrl) return null;
      const [mainBlob, thumbBlob] = await Promise.all([
        compressDataUrlToBlob(photo.dataUrl, maxDim, quality),
        compressDataUrlToBlob(photo.dataUrl, 360, 0.68),
      ]);
      return {
        file: new File([mainBlob], "photo.jpg", { type: "image/jpeg" }),
        thumb: new File([thumbBlob], "thumb.jpg", { type: "image/jpeg" }),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message.toLowerCase() : "";
      if (message.includes("cancel") || message.includes("user cancelled")) {
        return null;
      }
      throw error instanceof Error
        ? error
        : new Error("Unable to capture photo.");
    }
  }

  if (typeof document === "undefined") {
    throw new Error("Photo selection is unavailable.");
  }

  return new Promise<{ file: File; thumb: File } | null>((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/jpeg,image/png,image/webp,image/*";
    if (mode === "camera") {
      input.setAttribute("capture", "environment");
    }

    let settled = false;
    input.onchange = async () => {
      settled = true;
      const picked = input.files?.[0];
      if (!picked) {
        resolve(null);
        return;
      }
      try {
        const compressed = await compressImageFileToBlob(picked, maxDim, quality);
        resolve(compressed);
      } catch (err) {
        reject(err);
      }
    };

    const onFocus = () => {
      setTimeout(() => {
        if (!settled) {
          resolve(null);
        }
        window.removeEventListener("focus", onFocus);
      }, 400);
    };
    window.addEventListener("focus", onFocus);
    input.click();
  });
}

let lastHandledDeepLink: string | null = null;
let lastHandledDeepLinkAt = 0;

export async function openExternalUrl(url: string): Promise<void> {
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Browser")) {
    await Browser.open({ url });
    return;
  }
  if (typeof window !== "undefined") {
    window.open(url, "_blank", "noopener,noreferrer");
  }
}

export async function closeExternalBrowser(): Promise<void> {
  if (Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Browser")) {
    await Browser.close().catch(() => {});
  }
}

export function registerAppUrlOpenListener(
  handler: (url: string) => void,
): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let removed = false;
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  const dispatch = (url: string) => {
    const now = Date.now();
    if (
      removed ||
      !url ||
      (url === lastHandledDeepLink && now - lastHandledDeepLinkAt < 2000)
    ) {
      return;
    }
    lastHandledDeepLink = url;
    lastHandledDeepLinkAt = now;
    handler(url);
  };

  void App.addListener("appUrlOpen", (event) => {
    if (event.url) {
      dispatch(event.url);
    }
  }).then((handle) => {
    if (removed) {
      void handle.remove();
    } else {
      listenerHandle = handle;
    }
  });

  void App.getLaunchUrl()
    .then((result) => {
      if (result?.url) {
        dispatch(result.url);
      }
    })
    .catch(() => {});

  return () => {
    removed = true;
    if (listenerHandle) {
      void listenerHandle.remove();
    }
  };
}

export function registerAppStateChangeListener(
  onStateChange: (isActive: boolean) => void,
): () => void {
  if (!Capacitor.isNativePlatform()) {
    return () => {};
  }

  let removed = false;
  let listenerHandle: { remove: () => Promise<void> } | null = null;

  void App.addListener("appStateChange", ({ isActive }) => {
    if (!removed) {
      onStateChange(isActive);
    }
  })
    .then((handle) => {
      if (removed) {
        void handle.remove().catch(() => {});
      } else {
        listenerHandle = handle;
      }
    })
    .catch(() => {});

  return () => {
    removed = true;
    if (listenerHandle) {
      void listenerHandle.remove().catch(() => {});
      listenerHandle = null;
    }
  };
}

export async function saveLanguagePreference(lang: "en" | "bn"): Promise<void> {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LANG_STORAGE_KEY, lang);
    }
  } catch {
    // Ignore storage failures
  }

  try {
    if (Capacitor.isNativePlatform()) {
      await Preferences.set({ key: LANG_STORAGE_KEY, value: lang });
    }
  } catch {
    // Ignore Capacitor Preferences failures
  }
}

export async function getLanguagePreference(): Promise<"en" | "bn" | null> {
  try {
    if (Capacitor.isNativePlatform()) {
      const { value } = await Preferences.get({ key: LANG_STORAGE_KEY });
      if (value === "en" || value === "bn") {
        return value;
      }
    }
    if (typeof window !== "undefined") {
      const value = window.localStorage.getItem(LANG_STORAGE_KEY);
      if (value === "en" || value === "bn") {
        return value;
      }
    }
  } catch {
    // Ignore storage failures
  }
  return null;
}
