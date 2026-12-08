import { createHash, randomBytes } from "node:crypto";

export type OneTimeTokenPurpose = "android_oauth" | "sse_stream";

export interface OneTimeTokenPayload {
  userId: string;
  purpose: OneTimeTokenPurpose;
  redirectPath: string | null;
}

export interface OneTimeTokenRecord extends OneTimeTokenPayload {
  expiresAt: number;
}

export interface OneTimeTokenStore {
  set(tokenHash: string, record: OneTimeTokenRecord): Promise<void>;
  takeAndDelete(tokenHash: string): Promise<OneTimeTokenRecord | null>;
}

export interface IssueOneTimeTokenInput {
  userId: string;
  purpose: OneTimeTokenPurpose;
  redirectPath?: string | null;
}

export interface IssuedOneTimeToken {
  code: string;
  expiresAt: number;
}

export interface OneTimeTokenServiceOptions {
  store?: OneTimeTokenStore;
  now?: () => number;
}

export interface OneTimeTokenService {
  issue(input: IssueOneTimeTokenInput): Promise<IssuedOneTimeToken>;
  consume(
    code: string,
    expectedPurpose: OneTimeTokenPurpose
  ): Promise<OneTimeTokenPayload | null>;
}

export const PURPOSE_TTL_MS: Record<OneTimeTokenPurpose, number> = {
  android_oauth: 60_000,
  sse_stream: 30_000,
};

const MAX_CODE_LENGTH = 128;
const BASE64URL_CODE_PATTERN = /^[A-Za-z0-9_-]+$/;
const CONTROL_CHAR_PATTERN = /[\u0000-\u001f\u007f]/;

export class OneTimeTokenValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OneTimeTokenValidationError";
  }
}

function hashTokenCode(code: string): string {
  return createHash("sha256").update(code, "utf8").digest("hex");
}

function isValidPurpose(value: unknown): value is OneTimeTokenPurpose {
  return value === "android_oauth" || value === "sse_stream";
}

/**
 * Validates an optional relative redirect path to prevent open redirects.
 * Only single-leading-slash relative paths without backslashes, control
 * characters, or scheme/authority tricks are accepted.
 */
function validateRedirectPath(redirectPath: string | null | undefined): string | null {
  if (redirectPath === undefined || redirectPath === null) {
    return null;
  }

  if (typeof redirectPath !== "string") {
    throw new OneTimeTokenValidationError("redirectPath must be a string.");
  }

  if (
    redirectPath.length === 0 ||
    redirectPath !== redirectPath.trim() ||
    CONTROL_CHAR_PATTERN.test(redirectPath) ||
    redirectPath.includes("\\") ||
    !redirectPath.startsWith("/") ||
    redirectPath.startsWith("//")
  ) {
    throw new OneTimeTokenValidationError(
      "redirectPath must be a relative path starting with a single '/'."
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(redirectPath, "https://internal.invalid");
  } catch {
    throw new OneTimeTokenValidationError("redirectPath is not a valid relative URL.");
  }

  if (
    parsed.origin !== "https://internal.invalid" ||
    !parsed.pathname.startsWith("/") ||
    parsed.pathname.startsWith("//")
  ) {
    throw new OneTimeTokenValidationError(
      "redirectPath must resolve to a relative path on the same origin."
    );
  }

  return redirectPath;
}

/**
 * Deterministic in-memory store for development and unit testing.
 * Relies on Node.js single-threaded Map operations between get and delete
 * with no intervening awaits so takeAndDelete is atomic.
 */
export class InMemoryOneTimeTokenStore implements OneTimeTokenStore {
  private readonly records = new Map<string, OneTimeTokenRecord>();
  private readonly now: () => number;

  constructor(now: () => number = () => Date.now()) {
    this.now = now;
  }

  async set(tokenHash: string, record: OneTimeTokenRecord): Promise<void> {
    this.pruneExpired();
    this.records.set(tokenHash, { ...record });
  }

  async takeAndDelete(tokenHash: string): Promise<OneTimeTokenRecord | null> {
    const record = this.records.get(tokenHash);
    if (!record) {
      return null;
    }
    this.records.delete(tokenHash);
    return { ...record };
  }

  get size(): number {
    return this.records.size;
  }

  private pruneExpired(): void {
    const currentNow = this.now();
    for (const [hash, record] of this.records.entries()) {
      if (currentNow > record.expiresAt) {
        this.records.delete(hash);
      }
    }
  }
}

export function createOneTimeTokenService(
  options: OneTimeTokenServiceOptions = {}
): OneTimeTokenService {
  const now = options.now ?? (() => Date.now());
  const store = options.store ?? new InMemoryOneTimeTokenStore(now);

  return {
    async issue(input: IssueOneTimeTokenInput): Promise<IssuedOneTimeToken> {
      if (typeof input.userId !== "string" || input.userId.trim().length === 0) {
        throw new OneTimeTokenValidationError("userId must be a non-empty string.");
      }

      if (!isValidPurpose(input.purpose)) {
        throw new OneTimeTokenValidationError("Unsupported one-time token purpose.");
      }

      const redirectPath = validateRedirectPath(input.redirectPath);
      const code = randomBytes(32).toString("base64url");
      const tokenHash = hashTokenCode(code);
      const expiresAt = now() + PURPOSE_TTL_MS[input.purpose];

      await store.set(tokenHash, {
        userId: input.userId,
        purpose: input.purpose,
        redirectPath,
        expiresAt,
      });

      return { code, expiresAt };
    },

    async consume(
      code: string,
      expectedPurpose: OneTimeTokenPurpose
    ): Promise<OneTimeTokenPayload | null> {
      if (
        typeof code !== "string" ||
        code.length === 0 ||
        code.length > MAX_CODE_LENGTH ||
        !BASE64URL_CODE_PATTERN.test(code) ||
        !isValidPurpose(expectedPurpose)
      ) {
        return null;
      }

      const tokenHash = hashTokenCode(code);
      const record = await store.takeAndDelete(tokenHash);
      if (!record) {
        return null;
      }

      if (now() > record.expiresAt) {
        return null;
      }

      if (record.purpose !== expectedPurpose) {
        return null;
      }

      return {
        userId: record.userId,
        purpose: record.purpose,
        redirectPath: record.redirectPath,
      };
    },
  };
}
