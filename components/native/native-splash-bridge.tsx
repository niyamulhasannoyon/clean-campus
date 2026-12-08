"use client";

import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";
import { useEffect } from "react";
import { createSplashController } from "@/lib/splash-lifecycle";

export function NativeSplashBridge() {
  useEffect(() => {
    const controller = createSplashController({
      isNativePlatform: () => Capacitor.isNativePlatform(),
      hideSplash: (options) => SplashScreen.hide(options),
    });

    controller.start();
    controller.markAppReady();

    return () => {
      controller.dispose();
    };
  }, []);

  return null;
}
