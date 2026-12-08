export const IMAGE_PRESETS = {
  avatar: 96,
  thumb: 200,
  card: 640,
  lightbox: 1440,
} as const;

export type ImagePreset = keyof typeof IMAGE_PRESETS;

export interface OptimizeImageUrlOptions {
  width?: number;
}

export interface ResponsiveImageOptions {
  width?: number;
  sizes?: string;
  priority?: boolean;
}

export interface ResponsiveImageProps {
  src: string;
  srcSet?: string;
  sizes?: string;
  loading: "lazy" | "eager";
  decoding: "async";
  fetchPriority?: "high" | "low" | "auto";
}

const MIN_WIDTH = 32;
const MAX_WIDTH = 2048;
const CLOUDINARY_HOST = "res.cloudinary.com";
const CLOUDINARY_UPLOAD_PATH_RE = /^\/([^/]+)\/image\/upload\/(.+)$/;
const CLOUDINARY_SIGNED_SEGMENT_RE = /^s--[A-Za-z0-9_-]+--$/;
const VERSION_SEGMENT_RE = /^v\d+$/;

function clampWidth(preset: ImagePreset, width?: number): number {
  const raw =
    typeof width === "number" && Number.isFinite(width)
      ? width
      : IMAGE_PRESETS[preset];
  return Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(raw)));
}

function hasAutoTransformSegment(restPath: string): boolean {
  const segments = restPath.split("/");
  // Check segments before the version segment (or before the final asset segment)
  for (let i = 0; i < segments.length - 1; i++) {
    const seg = segments[i];
    if (VERSION_SEGMENT_RE.test(seg)) {
      break;
    }
    const tokens = seg.split(",");
    if (tokens.some((t) => t === "f_auto" || t === "q_auto")) {
      return true;
    }
  }
  return false;
}

function sanitizeAndParseUrl(
  src: string | null | undefined,
): { safeSrc: string; parsedHttpUrl: URL | null } {
  if (typeof src !== "string") {
    return { safeSrc: "", parsedHttpUrl: null };
  }

  const trimmed = src.trim();
  if (!trimmed) {
    return { safeSrc: "", parsedHttpUrl: null };
  }

  // Allow relative paths (e.g. /api/uploads/file/...), but reject protocol-relative //evil.com
  if (trimmed.startsWith("//")) {
    return { safeSrc: "", parsedHttpUrl: null };
  }
  if (trimmed.startsWith("/")) {
    return { safeSrc: trimmed, parsedHttpUrl: null };
  }

  const lower = trimmed.toLowerCase();

  // Allow data:image/* only; block data:text/html and other data: payloads
  if (lower.startsWith("data:")) {
    return lower.startsWith("data:image/")
      ? { safeSrc: trimmed, parsedHttpUrl: null }
      : { safeSrc: "", parsedHttpUrl: null };
  }

  if (lower.startsWith("blob:")) {
    return { safeSrc: trimmed, parsedHttpUrl: null };
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return { safeSrc: trimmed, parsedHttpUrl: parsed };
    }
    // Reject javascript:, vbscript:, file:, etc.
    return { safeSrc: "", parsedHttpUrl: null };
  } catch {
    // Reject anything with an explicit scheme-like prefix that failed URL parsing
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
      return { safeSrc: "", parsedHttpUrl: null };
    }
    return { safeSrc: trimmed, parsedHttpUrl: null };
  }
}

function isTransformableUnsignedCloudinaryUrl(parsed: URL): {
  cloudName: string;
  restPath: string;
} | null {
  if (parsed.hostname !== CLOUDINARY_HOST) {
    return null;
  }

  const match = CLOUDINARY_UPLOAD_PATH_RE.exec(parsed.pathname);
  if (!match) {
    return null;
  }

  const [, cloudName, restPath] = match;
  const firstSegment = restPath.split("/")[0] ?? "";

  if (CLOUDINARY_SIGNED_SEGMENT_RE.test(firstSegment)) {
    return null;
  }

  if (hasAutoTransformSegment(restPath)) {
    return null;
  }

  return { cloudName, restPath };
}

/**
 * Optimizes unsigned Cloudinary image delivery URLs with `f_auto,q_auto,c_limit,w_<width>,dpr_auto`
 * while passing through signed URLs, non-Cloudinary URLs, and relative paths untouched.
 * Returns `""` for empty inputs or dangerous URL schemes.
 */
export function optimizeImageUrl(
  src: string | null | undefined,
  preset: ImagePreset = "card",
  options?: OptimizeImageUrlOptions,
): string {
  const { safeSrc, parsedHttpUrl } = sanitizeAndParseUrl(src);
  if (!safeSrc || !parsedHttpUrl) {
    return safeSrc;
  }

  const cloudinaryParts = isTransformableUnsignedCloudinaryUrl(parsedHttpUrl);
  if (!cloudinaryParts) {
    return safeSrc;
  }

  const width = clampWidth(preset, options?.width);
  const transformed = new URL(parsedHttpUrl.toString());
  transformed.pathname = `/${cloudinaryParts.cloudName}/image/upload/f_auto,q_auto,c_limit,w_${width},dpr_auto/${cloudinaryParts.restPath}`;
  return transformed.toString();
}

/**
 * Generates responsive `<img>` attributes with lazy-loading defaults and
 * multi-density `srcSet` (`1x` and `2x`) for unsigned Cloudinary URLs.
 */
export function getResponsiveImageProps(
  src: string | null | undefined,
  preset: ImagePreset = "card",
  options?: ResponsiveImageOptions,
): ResponsiveImageProps {
  const priority = options?.priority === true;
  const baseProps: ResponsiveImageProps = {
    src: optimizeImageUrl(src, preset, { width: options?.width }),
    loading: priority ? "eager" : "lazy",
    decoding: "async",
    ...(priority ? { fetchPriority: "high" as const } : {}),
  };

  const { safeSrc, parsedHttpUrl } = sanitizeAndParseUrl(src);
  if (!safeSrc || !parsedHttpUrl) {
    return baseProps;
  }

  const cloudinaryParts = isTransformableUnsignedCloudinaryUrl(parsedHttpUrl);
  if (!cloudinaryParts) {
    return baseProps;
  }

  const w1 = clampWidth(preset, options?.width);
  const w2 = Math.min(MAX_WIDTH, w1 * 2);

  const src1 = optimizeImageUrl(safeSrc, preset, { width: w1 });
  const srcSet =
    w2 > w1
      ? `${src1} ${w1}w, ${optimizeImageUrl(safeSrc, preset, { width: w2 })} ${w2}w`
      : `${src1} ${w1}w`;

  return {
    ...baseProps,
    src: src1,
    srcSet,
    sizes: options?.sizes ?? `(max-width: ${w1}px) 100vw, ${w1}px`,
  };
}
