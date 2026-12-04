import { readFile } from "node:fs/promises";
import path from "node:path";
import type { z } from "zod";
import { prisma } from "@/lib/db";
import {
  detectImageMimeType,
  MAX_IMAGE_UPLOAD_BYTES,
  type AllowedImageMime,
} from "@/lib/storage";

const DEFAULT_OPENROUTER_MODEL = "nvidia/nemotron-3.5-super-vl:free";
const OPENROUTER_CHAT_COMPLETIONS_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MISTRAL_MODEL = "mistral-small-latest";
const DEFAULT_MISTRAL_AUDIO_MODEL = "voxtral-mini-latest";
const MISTRAL_CHAT_COMPLETIONS_URL = "https://api.mistral.ai/v1/chat/completions";
const MISTRAL_AUDIO_TRANSCRIPTIONS_URL = "https://api.mistral.ai/v1/audio/transcriptions";
const AI_TIMEOUT_MS = 25_000;
const ASSET_FETCH_TIMEOUT_MS = 10_000;

export class AiUnavailableError extends Error {
  readonly code = "AI_UNAVAILABLE";
  constructor(message = "AI service is currently unavailable.") {
    super(message);
    this.name = "AiUnavailableError";
  }
}

export class AiParseError extends Error {
  readonly code = "AI_PARSE_FAILED";
  constructor(message = "AI returned an invalid response.") {
    super(message);
    this.name = "AiParseError";
  }
}

export class InvalidImageSourceError extends Error {
  readonly code = "INVALID_IMAGE_SOURCE";
  constructor(message = "Image source is invalid or not permitted.") {
    super(message);
    this.name = "InvalidImageSourceError";
  }
}

function getOpenRouterApiKey(): string {
  return process.env.OPENROUTER_API_KEY?.trim() ?? "";
}

function getMistralApiKey(): string {
  return process.env.MISTRAL_API_KEY?.trim() ?? "";
}

export function isAiConfigured(): boolean {
  return getOpenRouterApiKey().length > 0 || getMistralApiKey().length > 0;
}

export function getOpenRouterModel(): string {
  return process.env.OPENROUTER_MODEL?.trim() || DEFAULT_OPENROUTER_MODEL;
}

export function getMistralModel(): string {
  return process.env.MISTRAL_MODEL?.trim() || DEFAULT_MISTRAL_MODEL;
}

export interface ResolvedImageBytes {
  bytes: Uint8Array;
  mimeType: AllowedImageMime;
}

async function fetchTrustedRemoteImage(
  targetUrl: URL,
  headers?: Record<string, string>,
): Promise<ResolvedImageBytes> {
  let response: Response;
  try {
    response = await fetch(targetUrl.toString(), {
      method: "GET",
      redirect: "error",
      headers,
      signal: AbortSignal.timeout(ASSET_FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new InvalidImageSourceError("Unable to load stored image.");
  }

  if (!response.ok) {
    throw new InvalidImageSourceError("Stored image could not be retrieved.");
  }

  const contentLength = Number(response.headers.get("content-length") ?? "0");
  if (contentLength > MAX_IMAGE_UPLOAD_BYTES) {
    throw new InvalidImageSourceError("Stored image exceeds allowed size.");
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_IMAGE_UPLOAD_BYTES) {
    throw new InvalidImageSourceError("Stored image exceeds allowed size.");
  }

  const mimeType = detectImageMimeType(bytes);
  if (!mimeType) {
    throw new InvalidImageSourceError("Stored file is not a supported image.");
  }
  return { bytes, mimeType };
}

/**
 * Resolves image bytes ONLY from trusted internal storage locations:
 * 1. PostgreSQL `StoredAsset` via `/api/uploads/file/...`
 * 2. Local `public/uploads/...` with strict path-traversal protection
 * 3. Configured Cloudinary delivery URLs (`https://res.cloudinary.com/<cloudName>/...`)
 * 4. Configured `S3_PUBLIC_URL` origin prefix (no arbitrary external URLs)
 */
export async function resolveStoredImageBytes(
  imageUrl: string,
): Promise<ResolvedImageBytes> {
  const trimmed = imageUrl.trim();
  if (!trimmed || trimmed.length > 1024 || trimmed.includes("..")) {
    throw new InvalidImageSourceError("Invalid image URL.");
  }

  // 1. Database-backed StoredAsset (/api/uploads/file/<key>)
  if (trimmed.startsWith("/api/uploads/file/")) {
    const rawKey = trimmed.slice("/api/uploads/file/".length).split(/[?#]/)[0] ?? "";
    const segments = rawKey.split("/").filter(Boolean);
    if (
      segments.length === 0 ||
      segments.some((part) => part === "." || part === ".." || part.includes("\\"))
    ) {
      throw new InvalidImageSourceError("Invalid stored asset key.");
    }

    const key = segments.join("/");
    const asset = await prisma.storedAsset.findUnique({
      where: { key },
      select: { data: true },
    });
    if (!asset) {
      throw new InvalidImageSourceError("Stored image asset could not be found.");
    }

    const bytes = new Uint8Array(asset.data);
    if (bytes.length === 0 || bytes.length > MAX_IMAGE_UPLOAD_BYTES) {
      throw new InvalidImageSourceError("Stored image exceeds allowed size.");
    }

    const mimeType = detectImageMimeType(bytes);
    if (!mimeType) {
      throw new InvalidImageSourceError("Stored asset is not a supported image.");
    }
    return { bytes, mimeType };
  }

  // 2. Local public/uploads/ fallback
  if (trimmed.startsWith("/uploads/")) {
    const relPath = trimmed.slice("/uploads/".length).split(/[?#]/)[0] ?? "";
    if (!relPath || relPath.includes("\\")) {
      throw new InvalidImageSourceError("Invalid local upload path.");
    }

    const uploadsRoot = path.resolve(process.cwd(), "public", "uploads");
    const resolvedPath = path.resolve(uploadsRoot, relPath);
    if (!resolvedPath.startsWith(`${uploadsRoot}${path.sep}`)) {
      throw new InvalidImageSourceError("Invalid local upload path.");
    }

    let fileBuffer: Buffer;
    try {
      fileBuffer = await readFile(resolvedPath);
    } catch {
      throw new InvalidImageSourceError("Uploaded image file was not found.");
    }

    const bytes = new Uint8Array(fileBuffer);
    if (bytes.length === 0 || bytes.length > MAX_IMAGE_UPLOAD_BYTES) {
      throw new InvalidImageSourceError("Uploaded image exceeds allowed size.");
    }

    const mimeType = detectImageMimeType(bytes);
    if (!mimeType) {
      throw new InvalidImageSourceError("Uploaded file is not a supported image.");
    }
    return { bytes, mimeType };
  }

  // 3. Configured Cloudinary delivery URL (https://res.cloudinary.com/<cloudName>/...)
  const cloudinaryCloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  if (cloudinaryCloudName && /^[a-zA-Z0-9_-]+$/.test(cloudinaryCloudName)) {
    let targetParsed: URL;
    try {
      targetParsed = new URL(trimmed);
    } catch {
      throw new InvalidImageSourceError("Invalid image URL.");
    }

    const expectedPrefix = `/${cloudinaryCloudName}/`;
    if (
      targetParsed.protocol === "https:" &&
      targetParsed.origin === "https://res.cloudinary.com" &&
      targetParsed.username === "" &&
      targetParsed.password === "" &&
      targetParsed.pathname.startsWith(expectedPrefix) &&
      !targetParsed.pathname.includes("..")
    ) {
      return fetchTrustedRemoteImage(targetParsed, {
        // Restrict negotiation to formats supported by detectImageMimeType (no AVIF).
        Accept: "image/jpeg,image/png,image/webp;q=0.9,*/*;q=0.8",
      });
    }
  }

  // 4. Configured S3_PUBLIC_URL origin only
  const s3PublicUrl = process.env.S3_PUBLIC_URL?.trim();
  if (s3PublicUrl) {
    let baseParsed: URL;
    let targetParsed: URL;
    try {
      baseParsed = new URL(s3PublicUrl);
      targetParsed = new URL(trimmed);
    } catch {
      throw new InvalidImageSourceError("Invalid image URL.");
    }

    const basePath = baseParsed.pathname.replace(/\/$/, "");
    const matchesPrefix =
      basePath === "" ||
      targetParsed.pathname === basePath ||
      targetParsed.pathname.startsWith(`${basePath}/`);

    if (
      targetParsed.origin === baseParsed.origin &&
      (targetParsed.protocol === "https:" || targetParsed.protocol === "http:") &&
      matchesPrefix
    ) {
      return fetchTrustedRemoteImage(targetParsed);
    }
  }

  throw new InvalidImageSourceError("Image source is not from trusted storage.");
}

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: string | Array<{ type?: string; text?: string }>;
    };
  }>;
}

function stripMarkdownJsonFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1]!.trim() : trimmed;
}

async function callStructuredJson<T>(params: {
  systemPrompt: string;
  textPrompt: string;
  imageDataUri?: string;
  zodSchema: z.ZodType<T>;
  temperature?: number;
}): Promise<T> {
  const openRouterKey = getOpenRouterApiKey();
  const mistralKey = getMistralApiKey();

  if (!openRouterKey && !mistralKey) {
    throw new AiUnavailableError("No AI API key is configured.");
  }

  const useOpenRouter = openRouterKey.length > 0;
  const url = useOpenRouter
    ? OPENROUTER_CHAT_COMPLETIONS_URL
    : MISTRAL_CHAT_COMPLETIONS_URL;
  const apiKey = useOpenRouter ? openRouterKey : mistralKey;
  const model = useOpenRouter ? getOpenRouterModel() : getMistralModel();

  const userContent = params.imageDataUri
    ? [
        { type: "text" as const, text: params.textPrompt },
        useOpenRouter
          ? { type: "image_url" as const, image_url: { url: params.imageDataUri } }
          : { type: "image_url" as const, image_url: params.imageDataUri },
      ]
    : params.textPrompt;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
  };
  if (useOpenRouter) {
    headers["HTTP-Referer"] = process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://cleancampus.local";
    headers["X-Title"] = "Clean Campus";
  }

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model,
        temperature: params.temperature ?? 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: params.systemPrompt,
          },
          {
            role: "user",
            content: userContent,
          },
        ],
      }),
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "AI request failed";
    console.error(`${useOpenRouter ? "OpenRouter" : "Mistral"} API error:`, msg);
    throw new AiUnavailableError("AI service is temporarily unavailable.");
  }

  if (!response.ok) {
    console.error(
      `${useOpenRouter ? "OpenRouter" : "Mistral"} API returned status ${response.status}`,
    );
    throw new AiUnavailableError("AI service is temporarily unavailable.");
  }

  let payload: ChatCompletionResponse;
  try {
    payload = (await response.json()) as ChatCompletionResponse;
  } catch {
    throw new AiParseError("AI returned an unreadable response.");
  }

  const rawContent = payload.choices?.[0]?.message?.content;
  const rawText =
    typeof rawContent === "string"
      ? rawContent
      : Array.isArray(rawContent)
        ? rawContent
            .map((part) => (typeof part.text === "string" ? part.text : ""))
            .join("")
        : "";

  const cleanedText = stripMarkdownJsonFence(rawText);
  if (!cleanedText) {
    throw new AiParseError("AI returned an empty response.");
  }

  let jsonValue: unknown;
  try {
    jsonValue = JSON.parse(cleanedText);
  } catch {
    throw new AiParseError("AI returned malformed JSON.");
  }

  const parsed = params.zodSchema.safeParse(jsonValue);
  if (!parsed.success) {
    throw new AiParseError("AI response failed schema validation.");
  }

  return parsed.data;
}

export async function generateStructuredJsonFromImage<T>(params: {
  prompt: string;
  imageBytes: Uint8Array;
  mimeType: AllowedImageMime;
  zodSchema: z.ZodType<T>;
  temperature?: number;
}): Promise<T> {
  const base64Data = Buffer.from(params.imageBytes).toString("base64");
  const dataUri = `data:${params.mimeType};base64,${base64Data}`;

  return callStructuredJson({
    systemPrompt:
      "You are a precise vision-to-JSON API. Always respond with a single valid JSON object matching the exact requested keys and types, with no markdown fences or extra text.",
    textPrompt: params.prompt,
    imageDataUri: dataUri,
    zodSchema: params.zodSchema,
    temperature: params.temperature,
  });
}

export async function generateStructuredJsonFromText<T>(params: {
  prompt: string;
  zodSchema: z.ZodType<T>;
  temperature?: number;
}): Promise<T> {
  return callStructuredJson({
    systemPrompt:
      "You are a precise JSON API. Always respond with a single valid JSON object matching the exact requested keys and types, with no markdown fences or extra text.",
    textPrompt: params.prompt,
    zodSchema: params.zodSchema,
    temperature: params.temperature,
  });
}

export async function transcribeAudioWithMistral(params: {
  audioBytes: Uint8Array;
  mimeType: string;
}): Promise<string> {
  const apiKey = getMistralApiKey();
  if (!apiKey) {
    throw new AiUnavailableError("MISTRAL_API_KEY is not configured for voice transcription.");
  }

  const ext = params.mimeType.includes("mp4")
    ? "mp4"
    : params.mimeType.includes("ogg")
      ? "ogg"
      : params.mimeType.includes("wav")
        ? "wav"
        : params.mimeType.includes("mpeg")
          ? "mp3"
          : "webm";

  const formData = new FormData();
  const blob = new Blob([Buffer.from(params.audioBytes)], {
    type: params.mimeType,
  });
  formData.append("file", blob, `voice-note.${ext}`);
  formData.append(
    "model",
    process.env.MISTRAL_AUDIO_MODEL?.trim() || DEFAULT_MISTRAL_AUDIO_MODEL,
  );

  let response: Response;
  try {
    response = await fetch(MISTRAL_AUDIO_TRANSCRIPTIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
      },
      body: formData,
      signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Mistral audio request failed";
    console.error("Mistral audio API error:", msg);
    throw new AiUnavailableError("Voice transcription service is temporarily unavailable.");
  }

  if (!response.ok) {
    console.error(`Mistral audio API returned status ${response.status}`);
    throw new AiUnavailableError("Voice transcription service is temporarily unavailable.");
  }

  let payload: { text?: unknown };
  try {
    payload = (await response.json()) as { text?: unknown };
  } catch {
    throw new AiParseError("Voice transcription returned an unreadable response.");
  }

  return typeof payload.text === "string" ? payload.text.trim() : "";
}
