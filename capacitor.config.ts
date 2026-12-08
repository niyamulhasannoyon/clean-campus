import type { CapacitorConfig } from "@capacitor/cli";
import type { KeyboardResize, KeyboardStyle } from "@capacitor/keyboard";

const serverUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: "bd.cleancampus.app",
  appName: "Clean Campus",
  webDir: "capacitor-dist",
  backgroundColor: "#F6F4EE",
  android: {
    allowMixedContent: Boolean(serverUrl && serverUrl.startsWith("http://")),
    backgroundColor: "#F6F4EE",
  },
  server: {
    androidScheme: "https",
    errorPath: "index.html",
    ...(serverUrl
      ? {
          url: serverUrl,
          cleartext: serverUrl.startsWith("http://"),
        }
      : {}),
  },
  plugins: {
    StatusBar: {
      style: "LIGHT",
      backgroundColor: "#F6F4EE",
      overlaysWebView: false,
    },
    SplashScreen: {
      backgroundColor: "#F6F4EE",
      launchShowDuration: 0,
      launchAutoHide: false,
      launchFadeOutDuration: 150,
      showSpinner: false,
    },
    Keyboard: {
      resize: "body" as KeyboardResize,
      style: "LIGHT" as KeyboardStyle,
    },
  },
};

export default config;
