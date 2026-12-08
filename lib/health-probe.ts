const DEFAULT_HEALTH_FALLBACK_ORIGIN = "https://cleancampus360.vercel.app";

const STATIC_ALLOWED_ORIGINS = [
  "https://localhost",
  "http://localhost",
  "capacitor://localhost",
  "http://10.0.2.2:3000",
  "http://localhost:3000",
] as const;

export interface HealthEnv {
  NEXT_PUBLIC_APP_URL?: string;
  VERCEL_PROJECT_PRODUCTION_URL?: string;
  [key: string]: string | undefined;
}

function normalizeHttpOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.origin === "null" ? null : parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Resolves the request Origin against a strict Capacitor/app allowlist.
 * Returns the exact allowed origin string or null if untrusted.
 */
export function resolveAllowedHealthOrigin(
  originHeader: string | null | undefined,
  env: HealthEnv = process.env,
): string | null {
  if (!originHeader || typeof originHeader !== "string") {
    return null;
  }

  const normalizedOrigin = originHeader.trim();
  if (!normalizedOrigin || normalizedOrigin === "null") {
    return null;
  }

  const allowed = new Set<string>(STATIC_ALLOWED_ORIGINS);

  const appOrigin = normalizeHttpOrigin(env.NEXT_PUBLIC_APP_URL);
  if (appOrigin) {
    allowed.add(appOrigin);
  }

  const vercelProdOrigin = normalizeHttpOrigin(
    env.VERCEL_PROJECT_PRODUCTION_URL,
  );
  if (vercelProdOrigin) {
    allowed.add(vercelProdOrigin);
  }

  return allowed.has(normalizedOrigin) ? normalizedOrigin : null;
}

/**
 * Builds strict non-cacheable CORS and security headers for /api/health.
 */
export function buildHealthHeaders(
  originHeader?: string | null,
  env: HealthEnv = process.env,
): Record<string, string> {
  const headers: Record<string, string> = {
    "Cache-Control": "no-store, no-cache, must-revalidate",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
    "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
  };

  const allowedOrigin = resolveAllowedHealthOrigin(originHeader, env);
  if (allowedOrigin) {
    headers["Access-Control-Allow-Origin"] = allowedOrigin;
  }

  return headers;
}

/**
 * Builds a safe /api/health probe URL from a target URL, falling back to the
 * production origin if the input is malformed or uses a non-HTTP(S) protocol.
 */
export function buildHealthProbeUrl(
  targetUrl?: string | null,
  timestamp?: number,
): string {
  let origin = DEFAULT_HEALTH_FALLBACK_ORIGIN;

  if (targetUrl && typeof targetUrl === "string") {
    try {
      const parsed = new URL(targetUrl.trim());
      if (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        parsed.origin !== "null"
      ) {
        origin = parsed.origin;
      }
    } catch {
      // Fall back to default production origin
    }
  }

  const base = `${origin}/api/health`;
  if (typeof timestamp === "number" && Number.isFinite(timestamp)) {
    return `${base}?_ping=${Math.floor(timestamp)}`;
  }
  return base;
}
