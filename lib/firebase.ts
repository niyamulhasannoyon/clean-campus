import { getApp, getApps, initializeApp, type FirebaseOptions } from "firebase/app";
import { getAnalytics, isSupported } from "firebase/analytics";
import { getDatabase, type Database } from "firebase/database";

const databaseUrl = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL?.trim() || undefined;

const firebaseConfig: FirebaseOptions = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  databaseURL: databaseUrl,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

export function getFirebaseApp() {
  const requiredConfig = ["apiKey", "authDomain", "projectId", "appId"] as const;
  const missing = requiredConfig.filter((key) => !firebaseConfig[key]);
  if (missing.length > 0) {
    throw new Error(`Missing Firebase configuration: ${missing.join(", ")}`);
  }

  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

export function isFirebaseRtdbEnabled(): boolean {
  return Boolean(
    databaseUrl &&
      firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId,
  );
}

export function getFirebaseDatabase(): Database | null {
  if (typeof window === "undefined" || !isFirebaseRtdbEnabled()) {
    return null;
  }

  return getDatabase(getFirebaseApp(), databaseUrl);
}

export async function initializeFirebaseAnalytics() {
  if (typeof window === "undefined" || !(await isSupported())) return null;
  return getAnalytics(getFirebaseApp());
}
