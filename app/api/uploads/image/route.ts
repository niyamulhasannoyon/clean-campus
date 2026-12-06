import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
} from "@/lib/api-response";
import {
  checkRateLimit,
  rateLimitErrorResponse,
} from "@/lib/rate-limit";
import { authenticateRequest } from "@/lib/server-auth";
import {
  detectImageMimeType,
  MAX_IMAGE_UPLOAD_BYTES,
  uploadImageAsset,
} from "@/lib/storage";

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  if (auth.rawUser.isSuspended) {
    return errorResponse(
      "ACCOUNT_SUSPENDED",
      "Your account is currently suspended in read-only mode.",
      403,
    );
  }

  const rl = await checkRateLimit({
    key: `upload:image:${auth.user.id}`,
    limit: 30,
    windowMs: 10 * 60 * 1000,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      rl,
      "Upload limit reached. Please wait a few minutes before uploading more photos.",
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return errorResponse(
      "INVALID_MULTIPART",
      "Expected multipart/form-data upload.",
      400,
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return errorResponse("MISSING_FILE", "Attach an image file to upload.", 400);
  }

  if (file.size <= 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
    return errorResponse(
      "FILE_TOO_LARGE",
      "Image must be 2 MB or smaller.",
      400,
    );
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = detectImageMimeType(bytes);
  if (!mimeType) {
    return errorResponse(
      "UNSUPPORTED_IMAGE_TYPE",
      "Only valid JPEG, PNG, or WebP images are allowed.",
      400,
    );
  }

  const purposeRaw = formData.get("purpose");
  const folder =
    purposeRaw === "avatar"
      ? "avatars"
      : purposeRaw === "report" || purposeRaw === "after"
        ? "reports"
        : "posts";

  let thumbBytes: Uint8Array | null = null;
  let thumbMimeType: ReturnType<typeof detectImageMimeType> = null;
  const thumbFile = formData.get("thumb");
  if (thumbFile instanceof File && thumbFile.size > 0 && thumbFile.size <= 512 * 1024) {
    const candidate = new Uint8Array(await thumbFile.arrayBuffer());
    const detected = detectImageMimeType(candidate);
    if (detected) {
      thumbBytes = candidate;
      thumbMimeType = detected;
    }
  }

  try {
    const uploaded = await uploadImageAsset({
      bytes,
      mimeType,
      folder,
      userId: auth.user.id,
      thumbBytes,
      thumbMimeType,
    });

    return successResponse(uploaded, 201);
  } catch (error) {
    console.error("Image upload failed:", getErrorMessage(error));
    return errorResponse(
      "UPLOAD_FAILED",
      "Unable to store image right now. Please try again.",
      500,
    );
  }
}
