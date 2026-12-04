import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import type { NextRequest } from "next/server";
import type { User, UserRole } from "@/types/auth";

export const AUTH_COOKIE = "cleancampus_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24;
const REMEMBERED_DURATION_SECONDS = 60 * 60 * 24 * 30;

export function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters");
  }
  return new TextEncoder().encode(secret);
}

export function assertAuthConfigured() {
  getJwtSecret();
}

export async function createAuthToken(user: User, rememberMe: boolean) {
  const duration = rememberMe
    ? REMEMBERED_DURATION_SECONDS
    : SESSION_DURATION_SECONDS;

  const token = await new SignJWT({
    role: user.role,
    fullName: user.fullName,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${duration}s`)
    .sign(getJwtSecret());

  return { token, duration };
}

export async function verifyAuthToken(
  token: string,
): Promise<{ userId: string; role: UserRole }> {
  const { payload } = await jwtVerify(token, getJwtSecret());
  if (
    typeof payload.sub !== "string" ||
    (payload.role !== "MEMBER" &&
      payload.role !== "STAFF" &&
      payload.role !== "ADMIN")
  ) {
    throw new Error("Invalid authentication token");
  }
  return { userId: payload.sub, role: payload.role };
}

export function extractBearerToken(headerValue: string | null): string | null {
  if (!headerValue) return null;
  const match = /^Bearer\s+(.+)$/i.exec(headerValue.trim());
  return match?.[1]?.trim() || null;
}

function extractCookieToken(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const [rawKey, ...rawVal] = part.trim().split("=");
    if (rawKey === name) {
      return decodeURIComponent(rawVal.join("="));
    }
  }
  return null;
}

export function getAuthTokenFromRequest(request: NextRequest | Request): string | null {
  const bearer = extractBearerToken(request.headers.get("authorization"));
  if (bearer) return bearer;

  if ("cookies" in request && typeof request.cookies?.get === "function") {
    return request.cookies.get(AUTH_COOKIE)?.value ?? null;
  }

  return extractCookieToken(request.headers.get("cookie"), AUTH_COOKIE);
}

export async function getAuthTokenFromServer(): Promise<string | null> {
  const headerStore = await headers();
  const bearer = extractBearerToken(headerStore.get("authorization"));
  if (bearer) return bearer;

  const cookieStore = await cookies();
  return cookieStore.get(AUTH_COOKIE)?.value ?? null;
}
