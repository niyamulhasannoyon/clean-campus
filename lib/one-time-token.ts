import { createHash, randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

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

export interface UpstashOneTimeTokenStoreOptions {
  restUrl: string;
  restToken: string;
  fetchFn?: typeof fetch;
  now?: () => number;
  keyPrefix?: string;
}

/**
 * Serverless-safe Upstash Redis store using atomic SET ... EX and GETDEL.
 */
export class UpstashOneTimeTokenStore implements OneTimeTokenStore {
  private readonly baseUrl: string;
  private readonly restToken: string;
  private readonly fetchFn: typeof fetch;
  private readonly now: () => number;
  private readonly keyPrefix: string;

  constructor(options: UpstashOneTimeTokenStoreOptions) {
    this.baseUrl = options.restUrl.trim().replace(/\/$/, "");
    this.restToken = options.restToken.trim();
    this.fetchFn = options.fetchFn ?? fetch;
    this.now = options.now ?? (() => Date.now());
    this.keyPrefix = options.keyPrefix ?? "cleancampus:ott:";
  }

  private async runPipeline(
    commands: Array<Array<string | number>>,
  ): Promise<Array<{ result?: unknown; error?: string }>> {
    const response = await this.fetchFn(`${this.baseUrl}/pipeline`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.restToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(commands),
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(`Upstash Redis request failed with status ${response.status}.`);
    }

    const payload = (await response.json()) as Array<{
      result?: unknown;
      error?: string;
    }>;

    if (!Array.isArray(payload) || payload.length === 0) {
      throw new Error("Unexpected Upstash Redis pipeline response.");
    }

    if (payload[0]?.error) {
      throw new Error(`Upstash Redis command error: ${payload[0].error}`);
    }

    return payload;
  }

  async set(tokenHash: string, record: OneTimeTokenRecord): Promise<void> {
    const ttlSeconds = Math.max(1, Math.ceil((record.expiresAt - this.now()) / 1000));
    await this.runPipeline([
      ["SET", `${this.keyPrefix}${tokenHash}`, JSON.stringify(record), "EX", ttlSeconds],
    ]);
  }

  async takeAndDelete(tokenHash: string): Promise<OneTimeTokenRecord | null> {
    const payload = await this.runPipeline([
      ["GETDEL", `${this.keyPrefix}${tokenHash}`],
    ]);
    const raw = payload[0]?.result;
    if (typeof raw !== "string" || raw.length === 0) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<OneTimeTokenRecord>;
      if (
        typeof parsed.userId !== "string" ||
        !isValidPurpose(parsed.purpose) ||
        typeof parsed.expiresAt !== "number"
      ) {
        return null;
      }
      return {
        userId: parsed.userId,
        purpose: parsed.purpose,
        redirectPath:
          typeof parsed.redirectPath === "string" ? parsed.redirectPath : null,
        expiresAt: parsed.expiresAt,
      };
    } catch {
      return null;
    }
  }
}

export interface PostgresOneTimeTokenDb {
  $executeRaw(query: Prisma.Sql): Promise<unknown>;
  $queryRaw<T = unknown>(query: Prisma.Sql): Promise<T>;
}

interface PostgresOneTimeTokenRow {
  userId: string;
  purpose: string;
  redirectPath: string | null;
  expiresAt: bigint | number | string;
}

/**
 * Serverless-safe PostgreSQL fallback using atomic DELETE ... RETURNING
 * when Upstash Redis is not configured.
 */
export class PostgresOneTimeTokenStore implements OneTimeTokenStore {
  private readonly db: PostgresOneTimeTokenDb;
  private readonly now: () => number;
  private tableInitPromise: Promise<void> | null = null;

  constructor(
    db: PostgresOneTimeTokenDb = prisma,
    now: () => number = () => Date.now(),
  ) {
    this.db = db;
    this.now = now;
  }

  private ensureTable(): Promise<void> {
    if (!this.tableInitPromise) {
      this.tableInitPromise = this.db
        .$executeRaw(
          Prisma.sql`
            CREATE TABLE IF NOT EXISTS "one_time_tokens" (
              "token_hash" TEXT PRIMARY KEY,
              "user_id" TEXT NOT NULL,
              "purpose" TEXT NOT NULL,
              "redirect_path" TEXT,
              "expires_at" BIGINT NOT NULL
            )
          `,
        )
        .then(() => undefined)
        .catch((error) => {
          this.tableInitPromise = null;
          throw error;
        });
    }
    return this.tableInitPromise;
  }

  async set(tokenHash: string, record: OneTimeTokenRecord): Promise<void> {
    await this.ensureTable();
    const currentNow = BigInt(this.now());
    const expiresAt = BigInt(record.expiresAt);

    await this.db.$executeRaw(
      Prisma.sql`DELETE FROM "one_time_tokens" WHERE "expires_at" < ${currentNow}`,
    );

    await this.db.$executeRaw(
      Prisma.sql`
        INSERT INTO "one_time_tokens" ("token_hash", "user_id", "purpose", "redirect_path", "expires_at")
        VALUES (${tokenHash}, ${record.userId}, ${record.purpose}, ${record.redirectPath}, ${expiresAt})
        ON CONFLICT ("token_hash") DO UPDATE SET
          "user_id" = EXCLUDED."user_id",
          "purpose" = EXCLUDED."purpose",
          "redirect_path" = EXCLUDED."redirect_path",
          "expires_at" = EXCLUDED."expires_at"
      `,
    );
  }

  async takeAndDelete(tokenHash: string): Promise<OneTimeTokenRecord | null> {
    await this.ensureTable();
    const rows = await this.db.$queryRaw<PostgresOneTimeTokenRow[]>(
      Prisma.sql`
        DELETE FROM "one_time_tokens"
        WHERE "token_hash" = ${tokenHash}
        RETURNING
          "user_id" AS "userId",
          "purpose",
          "redirect_path" AS "redirectPath",
          "expires_at" AS "expiresAt"
      `,
    );

    const row = rows[0];
    if (!row || !isValidPurpose(row.purpose)) {
      return null;
    }

    return {
      userId: row.userId,
      purpose: row.purpose,
      redirectPath: row.redirectPath ?? null,
      expiresAt: Number(row.expiresAt),
    };
  }
}

const globalForOneTimeToken = globalThis as unknown as {
  cleancampusOneTimeTokenStore?: InMemoryOneTimeTokenStore;
};

export function getDefaultOneTimeTokenStore(): OneTimeTokenStore {
  const restUrl = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const restToken = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (restUrl && restToken) {
    return new UpstashOneTimeTokenStore({ restUrl, restToken });
  }

  if (process.env.NODE_ENV === "production") {
    return new PostgresOneTimeTokenStore(prisma);
  }

  if (!globalForOneTimeToken.cleancampusOneTimeTokenStore) {
    globalForOneTimeToken.cleancampusOneTimeTokenStore =
      new InMemoryOneTimeTokenStore();
  }
  return globalForOneTimeToken.cleancampusOneTimeTokenStore;
}

export function getOneTimeTokenService(): OneTimeTokenService {
  return createOneTimeTokenService({ store: getDefaultOneTimeTokenStore() });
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
