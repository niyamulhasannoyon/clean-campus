"use client";

import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { isNativePushConfigured, savePushToken } from "@/lib/native";

const ANDROID_CHANNEL_ID = "cleancampus_updates";

function isSafeInternalRoute(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//")
  );
}

export function NativePushBridge() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const router = useRouter();

  const showToastRef = useRef(showToast);
  const routerRef = useRef(router);

  useEffect(() => {
    showToastRef.current = showToast;
  }, [showToast]);

  useEffect(() => {
    routerRef.current = router;
  }, [router]);

  const userId = user?.id ?? null;

  useEffect(() => {
    if (!userId || !Capacitor.isNativePlatform()) {
      return;
    }

    let cancelled = false;
    const handles: PluginListenerHandle[] = [];

    const setupPush = async () => {
      try {
        const pushConfigured = await isNativePushConfigured();
        if (cancelled || !pushConfigured) {
          return;
        }

        if (Capacitor.getPlatform() === "android") {
          await PushNotifications.createChannel({
            id: ANDROID_CHANNEL_ID,
            name: "Clean Campus Updates",
            description: "Urgent zone reports, task dispatches, and cleanup completions",
            importance: 4,
            visibility: 1,
            vibration: true,
          }).catch(() => {});
        }

        const regHandle = await PushNotifications.addListener(
          "registration",
          (token) => {
            if (cancelled || !token.value) return;
            void savePushToken(token.value);
            void apiFetch("/api/push/register", {
              method: "POST",
              body: JSON.stringify({
                token: token.value,
                platform: Capacitor.getPlatform(),
              }),
            }).catch(() => {});
          },
        );
        if (cancelled) {
          await regHandle.remove();
          return;
        }
        handles.push(regHandle);

        const errHandle = await PushNotifications.addListener(
          "registrationError",
          (err) => {
            if (process.env.NODE_ENV !== "production") {
              console.warn("[push] Native registration error:", err.error);
            }
          },
        );
        if (cancelled) {
          await errHandle.remove();
          return;
        }
        handles.push(errHandle);

        const recvHandle = await PushNotifications.addListener(
          "pushNotificationReceived",
          (notification) => {
            if (cancelled) return;
            const title = notification.title?.trim() || "Clean Campus";
            const description = notification.body?.trim() || undefined;
            showToastRef.current({
              title,
              description,
              tone: "success",
            });
          },
        );
        if (cancelled) {
          await recvHandle.remove();
          return;
        }
        handles.push(recvHandle);

        const actionHandle = await PushNotifications.addListener(
          "pushNotificationActionPerformed",
          (action) => {
            if (cancelled) return;
            const targetUrl = action.notification?.data?.url;
            if (isSafeInternalRoute(targetUrl)) {
              routerRef.current.push(targetUrl);
            }
          },
        );
        if (cancelled) {
          await actionHandle.remove();
          return;
        }
        handles.push(actionHandle);

        let permissions = await PushNotifications.checkPermissions();
        if (
          permissions.receive === "prompt" ||
          permissions.receive === "prompt-with-rationale"
        ) {
          permissions = await PushNotifications.requestPermissions();
        }

        if (cancelled || permissions.receive !== "granted") {
          return;
        }

        await PushNotifications.register();
      } catch (err) {
        if (process.env.NODE_ENV !== "production") {
          console.warn(
            "[push] Native push setup skipped:",
            err instanceof Error ? err.message : "Unknown error",
          );
        }
      }
    };

    void setupPush();

    return () => {
      cancelled = true;
      for (const handle of handles) {
        void handle.remove().catch(() => {});
      }
    };
  }, [userId]);

  return null;
}
