import { NextRequest } from "next/server";
import {
  AiParseError,
  AiUnavailableError,
  generateStructuredJsonFromText,
  isAiConfigured,
  transcribeAudioWithMistral,
} from "@/lib/ai";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
} from "@/lib/api-response";
import { CAMPUS_FLOOR_PRESETS } from "@/lib/constants";
import { prisma } from "@/lib/db";
import { checkRateLimit, rateLimitErrorResponse } from "@/lib/rate-limit";
import { authenticateRequest } from "@/lib/server-auth";
import {
  aiLanguageSchema,
  voiceToReportResponseSchema,
} from "@/lib/validations/ai";

const MAX_AUDIO_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/ogg",
  "audio/wav",
  "audio/mpeg",
]);

function normalizeAudioMimeType(rawMime: string, fileName: string): string | null {
  const baseMime = rawMime.split(";")[0]?.trim().toLowerCase() ?? "";
  if (ALLOWED_AUDIO_MIME_TYPES.has(baseMime)) {
    return baseMime;
  }
  if (baseMime === "audio/x-wav") return "audio/wav";
  if (baseMime === "audio/mp3") return "audio/mpeg";
  if (baseMime === "audio/m4a" || baseMime === "audio/x-m4a") return "audio/mp4";

  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "webm") return "audio/webm";
  if (ext === "mp4" || ext === "m4a") return "audio/mp4";
  if (ext === "ogg" || ext === "opus") return "audio/ogg";
  if (ext === "wav") return "audio/wav";
  if (ext === "mp3" || ext === "mpeg") return "audio/mpeg";

  return null;
}

function normalizeFloorHint(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const exact = CAMPUS_FLOOR_PRESETS.find(
    (f) => f.toLowerCase() === trimmed.toLowerCase(),
  );
  if (exact) return exact;

  const lower = trimmed.toLowerCase();
  if (lower.includes("ground") || lower.includes("নিচ") || lower.includes("গ্রাউন্ড")) {
    return "Ground Floor";
  }
  if (lower.includes("1st") || lower.includes("first") || lower.includes("এক তলা") || lower.includes("১ম")) {
    return "1st Floor";
  }
  if (lower.includes("2nd") || lower.includes("second") || lower.includes("দোতলা") || lower.includes("২য়")) {
    return "2nd Floor";
  }
  if (lower.includes("3rd") || lower.includes("third") || lower.includes("তিন তলা") || lower.includes("৩য়")) {
    return "3rd Floor";
  }
  if (lower.includes("4th") || lower.includes("fourth") || lower.includes("চার তলা") || lower.includes("৪র্থ")) {
    return "4th Floor";
  }
  if (lower.includes("5th") || lower.includes("fifth") || lower.includes("পাঁচ তলা") || lower.includes("৫ম")) {
    return "5th Floor";
  }
  if (lower.includes("outdoor") || lower.includes("field") || lower.includes("মাঠ") || lower.includes("বাইরে")) {
    return "Outdoor";
  }

  return trimmed;
}

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request, ["MEMBER", "ADMIN"]);
  if (auth.error) return auth.error;

  if (auth.user.isSuspended) {
    return errorResponse(
      "ACCOUNT_SUSPENDED",
      "Your account is currently suspended.",
      403,
    );
  }

  const rl = await checkRateLimit({
    key: `ai:voice-report:${auth.user.id}`,
    limit: 20,
    windowMs: 60 * 60 * 1000,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      rl,
      "Voice auto-fill limit reached (20 per hour). Please fill in the form manually or try again later.",
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return errorResponse(
      "INVALID_MULTIPART",
      "Expected multipart/form-data payload.",
      400,
    );
  }

  const audioFile = formData.get("audio");
  if (!(audioFile instanceof File)) {
    return errorResponse(
      "MISSING_AUDIO",
      "Record or attach an audio clip to continue.",
      400,
    );
  }

  if (audioFile.size <= 0 || audioFile.size > MAX_AUDIO_UPLOAD_BYTES) {
    return errorResponse(
      "INVALID_AUDIO_SIZE",
      "Audio clip must be between 1 byte and 4 MB.",
      400,
    );
  }

  const mimeType = normalizeAudioMimeType(audioFile.type, audioFile.name);
  if (!mimeType) {
    return errorResponse(
      "UNSUPPORTED_AUDIO_TYPE",
      "Unsupported audio format. Please use WebM, MP4, OGG, WAV, or MPEG.",
      400,
    );
  }

  const langRaw = formData.get("lang");
  const parsedLang = aiLanguageSchema.safeParse(
    typeof langRaw === "string" ? langRaw : undefined,
  );
  const lang = parsedLang.success ? parsedLang.data : "en";

  if (!isAiConfigured()) {
    return errorResponse(
      "AI_UNAVAILABLE",
      "Voice auto-fill is unavailable right now. Please enter the details manually.",
      503,
    );
  }

  try {
    const audioBytes = new Uint8Array(await audioFile.arrayBuffer());
    if (audioBytes.length === 0 || audioBytes.length > MAX_AUDIO_UPLOAD_BYTES) {
      return errorResponse(
        "INVALID_AUDIO_SIZE",
        "Audio clip must be between 1 byte and 4 MB.",
        400,
      );
    }

    const [transcriptText, zones] = await Promise.all([
      transcribeAudioWithMistral({ audioBytes, mimeType }),
      prisma.campusZone.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: "asc" }, { code: "asc" }],
        select: { id: true, code: true, nameEn: true, nameBn: true },
      }),
    ]);

    const zoneListText = zones
      .map((z) => `- "${z.code}": ${z.nameEn} (${z.nameBn})`)
      .join("\n");

    const langInstruction =
      lang === "bn"
        ? "Write title, description, spotDetailHint, and rejectionReason (if any) in natural, everyday Bangladeshi Bengali (বাংলা)."
        : "Write title, description, spotDetailHint, and rejectionReason (if any) in concise, natural Bangladeshi campus English.";

    const prompt = [
      "You are a campus cleanliness intake assistant for Clean Campus (a university campus waste & maintenance reporting app in Bangladesh).",
      "Analyze the user's voice transcript (which may be in Bangla, Banglish, or English) and return a single JSON object with the exact keys listed below.",
      langInstruction,
      "",
      `Voice transcript: ${JSON.stringify(transcriptText)}`,
      "",
      "Campus Zones (match zoneCodeHint to exact code when mentioned):",
      zoneListText || "- AC-1, AC-2, AD, CANTEEN, LIBRARY, GROUND",
      "",
      "Allowed floorHint values:",
      CAMPUS_FLOOR_PRESETS.join(", "),
      "",
      "Required JSON keys:",
      "- transcript: string (clean transcription of what the user said; empty string if silent)",
      "- isRelevant: boolean (false if silent, noise, or unrelated to campus waste/cleanliness)",
      "- rejectionReason: string | null (short polite message in requested language if isRelevant is false; otherwise null)",
      '- category: "GENERAL_WASTE" | "PLASTIC_BOTTLES" | "FOOD_WASTE" | "OVERFLOWING_BIN" | "WASHROOM_HYGIENE" | "LIQUID_SPILL" | "OTHER"',
      '- urgency: "LOW" | "NORMAL" | "URGENT" (URGENT if overflowing bin, spill, washroom mess, or urgent words like জরুরি/এখনই/urgent)',
      "- title: string (concise 3–7 word summary title)",
      "- description: string (1–2 practical sentences describing the cleanliness issue)",
      "- zoneCodeHint: string | null (exact zone code from the list above if building/hall/canteen/library/ground was mentioned, else null)",
      "- floorHint: string | null (exact match from Allowed floorHint values if a floor was mentioned, else null)",
      "- spotDetailHint: string | null (specific room number, corridor, staircase, or landmark if mentioned, else null)",
    ].join("\n");

    const aiResult = await generateStructuredJsonFromText({
      prompt,
      zodSchema: voiceToReportResponseSchema,
      temperature: 0.2,
    });

    const matchedZone = aiResult.zoneCodeHint
      ? zones.find(
          (z) => z.code.toLowerCase() === aiResult.zoneCodeHint?.trim().toLowerCase(),
        ) ?? null
      : null;

    return successResponse({
      ...aiResult,
      zoneIdHint: matchedZone?.id ?? null,
      zoneCodeHint: matchedZone?.code ?? aiResult.zoneCodeHint,
      floorHint: normalizeFloorHint(aiResult.floorHint),
    });
  } catch (error) {
    if (error instanceof AiUnavailableError) {
      return errorResponse(
        "AI_UNAVAILABLE",
        "Voice auto-fill is temporarily unavailable. Please fill in the form manually.",
        503,
      );
    }
    if (error instanceof AiParseError) {
      return errorResponse(
        "AI_PARSE_FAILED",
        "Could not interpret the voice note cleanly. Please try again or fill in manually.",
        502,
      );
    }
    console.error("Voice-to-report error:", getErrorMessage(error));
    return errorResponse(
      "AI_UNAVAILABLE",
      "Voice auto-fill is temporarily unavailable. Please fill in the form manually.",
      503,
    );
  }
}
