import { NextRequest } from "next/server";
import {
  AiParseError,
  AiUnavailableError,
  generateStructuredJsonFromImage,
  InvalidImageSourceError,
  isAiConfigured,
  resolveStoredImageBytes,
} from "@/lib/ai";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { checkRateLimit, rateLimitErrorResponse } from "@/lib/rate-limit";
import { authenticateRequest } from "@/lib/server-auth";
import {
  detectImageMimeType,
  MAX_IMAGE_UPLOAD_BYTES,
  type AllowedImageMime,
} from "@/lib/storage";
import {
  aiLanguageSchema,
  analyzeIssueAiOutputSchema,
  analyzeIssueJsonInputSchema,
} from "@/lib/validations/ai";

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
    key: `ai:issue:${auth.user.id}`,
    limit: 20,
    windowMs: 60 * 60 * 1000,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      rl,
      "Photo analysis limit reached (20 per hour). Please fill in the form manually or try again later.",
    );
  }

  let imageBytes: Uint8Array;
  let mimeType: AllowedImageMime;
  let lang: "en" | "bn" = "en";

  const contentType = request.headers.get("content-type")?.toLowerCase() ?? "";

  if (contentType.includes("multipart/form-data")) {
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

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return errorResponse(
        "MISSING_FILE",
        "Attach a photo of the campus issue to analyze.",
        400,
      );
    }

    if (file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
      return errorResponse(
        "FILE_TOO_LARGE",
        "Image must be 2 MB or smaller.",
        400,
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const detected = detectImageMimeType(bytes);
    if (!detected) {
      return errorResponse(
        "UNSUPPORTED_IMAGE_TYPE",
        "Only valid JPEG, PNG, or WebP images are allowed.",
        400,
      );
    }

    const langRaw = formData.get("lang");
    const parsedLang = aiLanguageSchema.safeParse(
      typeof langRaw === "string" ? langRaw : undefined,
    );
    lang = parsedLang.success ? parsedLang.data : "en";
    imageBytes = bytes;
    mimeType = detected;
  } else {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
    }

    const parsedInput = analyzeIssueJsonInputSchema.safeParse(body);
    if (!parsedInput.success) {
      return validationErrorResponse(parsedInput.error);
    }

    lang = parsedInput.data.lang;
    try {
      const resolved = await resolveStoredImageBytes(parsedInput.data.imageUrl);
      imageBytes = resolved.bytes;
      mimeType = resolved.mimeType;
    } catch (error) {
      if (error instanceof InvalidImageSourceError) {
        return errorResponse("INVALID_IMAGE_SOURCE", error.message, 400);
      }
      return errorResponse(
        "INVALID_IMAGE_SOURCE",
        "Unable to load the selected image.",
        400,
      );
    }
  }

  if (!isAiConfigured()) {
    return errorResponse(
      "AI_UNAVAILABLE",
      "Photo auto-fill is unavailable right now. Please enter the details manually.",
      503,
    );
  }

  try {
    const langInstruction =
      lang === "bn"
        ? "Write title, description, and rejectionReason (if any) in natural, everyday Bangladeshi Bengali (বাংলা)."
        : "Write title, description, and rejectionReason (if any) in concise, natural Bangladeshi campus English.";

    const prompt = [
      "You are a campus cleanliness triage assistant for Clean Campus (a university campus sanitation & maintenance platform in Bangladesh).",
      "Inspect the uploaded photo and return structured JSON describing the cleanliness/waste issue.",
      langInstruction,
      "",
      "Return a single JSON object with these exact keys:",
      '{ "isCampusIssue": boolean, "rejectionReason": string | null, "category": "GENERAL_WASTE" | "PLASTIC_BOTTLES" | "FOOD_WASTE" | "OVERFLOWING_BIN" | "WASHROOM_HYGIENE" | "LIQUID_SPILL" | "OTHER", "urgency": "LOW" | "NORMAL" | "URGENT", "title": string, "description": string, "confidence": "HIGH" | "MEDIUM" | "LOW" }',
      "",
      "Rules:",
      "- Set isCampusIssue to false ONLY if the photo is clearly a selfie, meme, blank screen, or unrelated/inappropriate content. Provide a short polite rejectionReason in the requested language.",
      "- If isCampusIssue is true, set rejectionReason to null.",
      "- Pick the single best matching category from GENERAL_WASTE, PLASTIC_BOTTLES, FOOD_WASTE, OVERFLOWING_BIN, WASHROOM_HYGIENE, LIQUID_SPILL, OTHER.",
      "- urgency: URGENT for overflowing bins blocking paths, liquid spills creating slip hazards, foul washrooms, or rotting food; NORMAL for standard litter/bottles; LOW for minor dry debris.",
      "- title: concise 3–7 word issue summary.",
      "- description: 1–2 practical sentences describing the mess so cleaning staff know what tools/bags to bring.",
      "- confidence: HIGH, MEDIUM, or LOW.",
    ].join("\n");

    const aiResult = await generateStructuredJsonFromImage({
      prompt,
      imageBytes,
      mimeType,
      zodSchema: analyzeIssueAiOutputSchema,
      temperature: 0.2,
    });

    return successResponse(aiResult);
  } catch (error) {
    if (error instanceof AiUnavailableError) {
      return errorResponse(
        "AI_UNAVAILABLE",
        "Photo auto-fill is temporarily unavailable. Please fill in the form manually.",
        503,
      );
    }
    if (error instanceof AiParseError) {
      return errorResponse(
        "AI_PARSE_FAILED",
        "Could not interpret the photo cleanly. Please fill in the form manually.",
        502,
      );
    }
    console.error("Analyze issue error:", getErrorMessage(error));
    return errorResponse(
      "AI_UNAVAILABLE",
      "Photo auto-fill is temporarily unavailable. Please fill in the form manually.",
      503,
    );
  }
}
