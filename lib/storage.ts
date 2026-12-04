import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/db";

export const MAX_IMAGE_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
const CLOUDINARY_UPLOAD_TIMEOUT_MS = 15_000;

export type AllowedImageMime = "image/jpeg" | "image/png" | "image/webp";

const MIME_TO_EXT: Record<AllowedImageMime, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * Validates image binary content using file magic bytes rather than trusting
 * client-supplied MIME types or extensions.
 */
export function detectImageMimeType(bytes: Uint8Array): AllowedImageMime | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }

  // WebP: RIFF....WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "image/webp";
  }

  return null;
}

interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folderPrefix: string;
}

function getCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }

  const rawPrefix = process.env.CLOUDINARY_FOLDER_PREFIX?.trim() ?? "";
  const sanitizedPrefix = rawPrefix
    .replace(/^\/+|\/+$/g, "")
    .replace(/[^a-zA-Z0-9_/-]/g, "");
  const folderPrefix = sanitizedPrefix || "cleancampus";

  return {
    cloudName,
    apiKey,
    apiSecret,
    folderPrefix,
  };
}

/**
 * Generates Cloudinary's SHA-1 signature over sorted non-empty request params
 * followed by the API secret.
 */
export function signCloudinaryParams(
  params: Record<string, string>,
  apiSecret: string,
): string {
  const toSign = Object.keys(params)
    .sort()
    .filter((key) => params[key] !== undefined && params[key] !== "")
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  return createHash("sha1")
    .update(`${toSign}${apiSecret}`)
    .digest("hex");
}

/**
 * Inserts Cloudinary automatic format/quality and thumbnail transformation
 * segments directly into the delivery URL without extra upload requests.
 */
export function buildCloudinaryDeliveryUrls(secureUrl: string): {
  url: string;
  thumbUrl: string;
} {
  const parsed = new URL(secureUrl);
  const marker = "/image/upload/";
  const idx = parsed.pathname.indexOf(marker);
  if (idx === -1) {
    return { url: secureUrl, thumbUrl: secureUrl };
  }

  const before = parsed.pathname.slice(0, idx + marker.length);
  const after = parsed.pathname.slice(idx + marker.length);

  const mainUrl = new URL(parsed.toString());
  mainUrl.pathname = `${before}f_auto,q_auto/${after}`;

  const thumbUrl = new URL(parsed.toString());
  thumbUrl.pathname = `${before}c_fill,w_480,f_auto,q_auto/${after}`;

  return {
    url: mainUrl.toString(),
    thumbUrl: thumbUrl.toString(),
  };
}

async function uploadToCloudinary(params: {
  config: CloudinaryConfig;
  bytes: Uint8Array;
  mimeType: AllowedImageMime;
  folder: "reports" | "posts" | "avatars";
  userId: string;
}): Promise<{ url: string; thumbUrl: string }> {
  const ext = MIME_TO_EXT[params.mimeType];
  const safeUserId = params.userId.replace(/[^a-zA-Z0-9_-]/g, "");
  const randomSuffix = randomBytes(4).toString("hex");
  const publicId = safeUserId
    ? `${safeUserId}-${Date.now()}-${randomSuffix}`
    : `${Date.now()}-${randomSuffix}`;
  const cloudinaryFolder = `${params.config.folderPrefix}/${params.folder}`;
  const timestamp = Math.floor(Date.now() / 1000).toString();

  const signature = signCloudinaryParams(
    {
      folder: cloudinaryFolder,
      public_id: publicId,
      timestamp,
    },
    params.config.apiSecret,
  );

  const formData = new FormData();
  formData.append(
    "file",
    new Blob([Uint8Array.from(params.bytes)], { type: params.mimeType }),
    `${publicId}.${ext}`,
  );
  formData.append("api_key", params.config.apiKey);
  formData.append("timestamp", timestamp);
  formData.append("folder", cloudinaryFolder);
  formData.append("public_id", publicId);
  formData.append("signature", signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${encodeURIComponent(params.config.cloudName)}/image/upload`;
  const response = await fetch(endpoint, {
    method: "POST",
    body: formData,
    signal: AbortSignal.timeout(CLOUDINARY_UPLOAD_TIMEOUT_MS),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(
      `Cloudinary upload failed (${response.status}): ${errText.slice(0, 200)}`,
    );
  }

  const payload = (await response.json()) as { secure_url?: unknown };
  if (
    typeof payload.secure_url !== "string" ||
    !payload.secure_url.startsWith("https://")
  ) {
    throw new Error("Cloudinary upload did not return a valid secure_url.");
  }

  return buildCloudinaryDeliveryUrls(payload.secure_url);
}

interface S3Config {
  bucket: string;
  region: string;
  endpoint?: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicUrl?: string;
}

function getS3Config(): S3Config | null {
  const bucket = process.env.S3_BUCKET?.trim();
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();

  if (!bucket || !accessKeyId || !secretAccessKey) {
    return null;
  }

  return {
    bucket,
    region: process.env.S3_REGION?.trim() || "auto",
    endpoint: process.env.S3_ENDPOINT?.trim() || undefined,
    accessKeyId,
    secretAccessKey,
    publicUrl: process.env.S3_PUBLIC_URL?.trim() || undefined,
  };
}

let cachedS3Client: S3Client | null = null;
let cachedS3Key = "";

function getS3Client(config: S3Config): S3Client {
  const cacheKey = `${config.bucket}|${config.region}|${config.endpoint ?? ""}|${config.accessKeyId}`;
  if (!cachedS3Client || cachedS3Key !== cacheKey) {
    cachedS3Client = new S3Client({
      region: config.region,
      ...(config.endpoint
        ? {
            endpoint: config.endpoint,
            forcePathStyle: true,
          }
        : {}),
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });
    cachedS3Key = cacheKey;
  }
  return cachedS3Client;
}

async function storeInDatabase(params: {
  key: string;
  body: Buffer;
  contentType: AllowedImageMime;
}): Promise<string> {
  const normalizedKey = params.key.split(path.sep).join("/");
  await prisma.storedAsset.upsert({
    where: { key: normalizedKey },
    create: {
      key: normalizedKey,
      contentType: params.contentType,
      data: Uint8Array.from(params.body),
    },
    update: {
      contentType: params.contentType,
      data: Uint8Array.from(params.body),
    },
  });
  return `/api/uploads/file/${normalizedKey}`;
}

async function storeObject(params: {
  key: string;
  body: Buffer;
  contentType: AllowedImageMime;
}): Promise<string> {
  const s3Config = getS3Config();
  if (s3Config) {
    const client = getS3Client(s3Config);
    await client.send(
      new PutObjectCommand({
        Bucket: s3Config.bucket,
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );

    if (s3Config.publicUrl) {
      return `${s3Config.publicUrl.replace(/\/$/, "")}/${params.key}`;
    }
    if (s3Config.endpoint) {
      return `${s3Config.endpoint.replace(/\/$/, "")}/${s3Config.bucket}/${params.key}`;
    }
    return `https://${s3Config.bucket}.s3.${s3Config.region}.amazonaws.com/${params.key}`;
  }

  // Serverless / production environments (e.g. Vercel) have a read-only filesystem;
  // persist compressed images in PostgreSQL when S3 is not configured.
  if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") {
    return storeInDatabase(params);
  }

  // Local development fallback under /public/uploads
  const uploadsRoot = path.resolve(process.cwd(), "public", "uploads");
  const resolvedPath = path.resolve(uploadsRoot, params.key);
  if (!resolvedPath.startsWith(`${uploadsRoot}${path.sep}`)) {
    throw new Error("Invalid upload path");
  }

  try {
    await mkdir(path.dirname(resolvedPath), { recursive: true });
    await writeFile(resolvedPath, params.body);
    return `/uploads/${params.key.split(path.sep).join("/")}`;
  } catch (error) {
    const code =
      error && typeof error === "object" && "code" in error
        ? String((error as { code?: unknown }).code)
        : "";
    if (code === "EROFS" || code === "EACCES" || code === "EPERM") {
      return storeInDatabase(params);
    }
    throw error;
  }
}

export async function uploadImageAsset(params: {
  bytes: Uint8Array;
  mimeType: AllowedImageMime;
  folder: "reports" | "posts" | "avatars";
  userId: string;
  thumbBytes?: Uint8Array | null;
  thumbMimeType?: AllowedImageMime | null;
}): Promise<{ url: string; thumbUrl: string }> {
  // 1. Primary: Cloudinary signed upload with automatic delivery transformations
  const cloudinaryConfig = getCloudinaryConfig();
  if (cloudinaryConfig) {
    return uploadToCloudinary({
      config: cloudinaryConfig,
      bytes: params.bytes,
      mimeType: params.mimeType,
      folder: params.folder,
      userId: params.userId,
    });
  }

  // 2 & 3. Fallback: S3 or local / Prisma StoredAsset
  const ext = MIME_TO_EXT[params.mimeType];
  const id = randomUUID();
  const safeUserId = params.userId.replace(/[^a-zA-Z0-9_-]/g, "");
  const mainKey = `${params.folder}/${safeUserId}/${id}.${ext}`;

  const url = await storeObject({
    key: mainKey,
    body: Buffer.from(params.bytes),
    contentType: params.mimeType,
  });

  if (params.thumbBytes && params.thumbMimeType) {
    const thumbExt = MIME_TO_EXT[params.thumbMimeType];
    const thumbKey = `${params.folder}/${safeUserId}/${id}-thumb.${thumbExt}`;
    const thumbUrl = await storeObject({
      key: thumbKey,
      body: Buffer.from(params.thumbBytes),
      contentType: params.thumbMimeType,
    });
    return { url, thumbUrl };
  }

  return { url, thumbUrl: url };
}
