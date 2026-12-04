import { importPKCS8, SignJWT } from "jose";
import { prisma } from "@/lib/db";

const FCM_SCOPE = "https://www.googleapis.com/auth/firebase.messaging";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const DEFAULT_ANDROID_CHANNEL_ID = "cleancampus_updates";
const DEFAULT_NOTIFICATION_COLOR = "#14532D";

interface FcmCredentials {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

interface CachedAccessToken {
  token: string;
  expiresAtMs: number;
}

export interface SendPushPayload {
  userId: string;
  title: string;
  body: string;
  url?: string;
  data?: Record<string, string | number | boolean | null | undefined>;
}

let loggedMissingConfig = false;
let cachedToken: CachedAccessToken | null = null;
let tokenRequestInFlight: Promise<string> | null = null;

function getFcmCredentials(): FcmCredentials | null {
  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const rawPrivateKey = process.env.FIREBASE_PRIVATE_KEY?.trim();

  if (!projectId || !clientEmail || !rawPrivateKey) {
    if (!loggedMissingConfig) {
      loggedMissingConfig = true;
      console.info(
        "[push] FCM credentials (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY) are not set; skipping native push delivery.",
      );
    }
    return null;
  }

  return {
    projectId,
    clientEmail,
    privateKey: rawPrivateKey.replace(/\\n/g, "\n"),
  };
}

async function fetchGoogleAccessToken(creds: FcmCredentials): Promise<string> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const signingKey = await importPKCS8(creds.privateKey, "RS256");

  const assertion = await new SignJWT({ scope: FCM_SCOPE })
    .setProtectedHeader({ alg: "RS256", typ: "JWT" })
    .setIssuer(creds.clientEmail)
    .setSubject(creds.clientEmail)
    .setAudience(GOOGLE_TOKEN_URL)
    .setIssuedAt(nowSeconds)
    .setExpirationTime(nowSeconds + 3600)
    .sign(signingKey);

  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(`OAuth token exchange failed (${response.status}): ${errorText}`);
  }

  const json = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
  };
  if (!json.access_token) {
    throw new Error("OAuth token response missing access_token");
  }

  const expiresInMs = Math.max(60, (json.expires_in ?? 3600) - 120) * 1000;
  cachedToken = {
    token: json.access_token,
    expiresAtMs: Date.now() + expiresInMs,
  };
  return json.access_token;
}

async function getGoogleAccessToken(creds: FcmCredentials): Promise<string> {
  if (cachedToken && cachedToken.expiresAtMs > Date.now()) {
    return cachedToken.token;
  }

  if (!tokenRequestInFlight) {
    tokenRequestInFlight = fetchGoogleAccessToken(creds).finally(() => {
      tokenRequestInFlight = null;
    });
  }

  return tokenRequestInFlight;
}

function isInvalidTokenError(payload: unknown): boolean {
  if (!payload || typeof payload !== "object") return false;
  const err = (payload as { error?: Record<string, unknown> }).error;
  if (!err || typeof err !== "object") return false;

  const status = typeof err.status === "string" ? err.status : "";
  const message = typeof err.message === "string" ? err.message : "";
  const details = Array.isArray(err.details) ? err.details : [];

  for (const detail of details) {
    if (detail && typeof detail === "object") {
      const errorCode = (detail as { errorCode?: unknown }).errorCode;
      if (errorCode === "UNREGISTERED" || errorCode === "INVALID_ARGUMENT") {
        return true;
      }
    }
  }

  if (status === "NOT_FOUND") return true;
  if (status === "INVALID_ARGUMENT" && /registration token|not a valid fcm/i.test(message)) {
    return true;
  }

  return false;
}

function serializeDataMap(
  url?: string,
  data?: Record<string, string | number | boolean | null | undefined>,
): Record<string, string> {
  const result: Record<string, string> = {};
  if (data) {
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined && value !== null) {
        result[key] = String(value);
      }
    }
  }
  if (url) {
    result.url = url;
  }
  return result;
}

export async function sendPushToUser(payload: SendPushPayload): Promise<void> {
  try {
    const creds = getFcmCredentials();
    if (!creds) return;

    const devices = await prisma.pushDeviceToken.findMany({
      where: { userId: payload.userId },
      select: { id: true, token: true },
    });

    if (devices.length === 0) return;

    const accessToken = await getGoogleAccessToken(creds);
    const endpoint = `https://fcm.googleapis.com/v1/projects/${creds.projectId}/messages:send`;
    const dataPayload = serializeDataMap(payload.url, payload.data);

    const staleDeviceIds: string[] = [];

    await Promise.allSettled(
      devices.map(async (device) => {
        try {
          const response = await fetch(endpoint, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              message: {
                token: device.token,
                notification: {
                  title: payload.title,
                  body: payload.body,
                },
                data: dataPayload,
                android: {
                  priority: "HIGH",
                  notification: {
                    channel_id: DEFAULT_ANDROID_CHANNEL_ID,
                    color: DEFAULT_NOTIFICATION_COLOR,
                  },
                },
              },
            }),
          });

          if (!response.ok) {
            const errorJson = await response.json().catch(() => null);
            if (isInvalidTokenError(errorJson)) {
              staleDeviceIds.push(device.id);
            } else {
              console.warn(
                `[push] FCM delivery failed (${response.status}) for device ${device.id}`,
              );
            }
          }
        } catch (err) {
          console.warn(
            "[push] FCM network error:",
            err instanceof Error ? err.message : "Unknown error",
          );
        }
      }),
    );

    if (staleDeviceIds.length > 0) {
      await prisma.pushDeviceToken.deleteMany({
        where: { id: { in: staleDeviceIds } },
      });
    }
  } catch (err) {
    console.warn(
      "[push] Unable to dispatch push notification:",
      err instanceof Error ? err.message : "Unknown error",
    );
  }
}

export async function sendPushToUsers(
  userIds: string[],
  payload: Omit<SendPushPayload, "userId">,
): Promise<void> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)));
  if (uniqueIds.length === 0) return;
  await Promise.allSettled(
    uniqueIds.map((userId) => sendPushToUser({ ...payload, userId })),
  );
}
