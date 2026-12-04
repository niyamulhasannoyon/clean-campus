import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { prisma } from "@/lib/db";
import {
  checkRateLimit,
  getClientIp,
  rateLimitErrorResponse,
} from "@/lib/rate-limit";
import { passwordResetRequestSchema } from "@/lib/validations/auth";

export async function POST(request: NextRequest) {
  const clientIp = getClientIp(request);
  const rl = await checkRateLimit({
    key: `auth:reset:ip:${clientIp}`,
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!rl.allowed) {
    return rateLimitErrorResponse(
      rl,
      "Too many password reset requests. Please try again in 15 minutes.",
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = passwordResetRequestSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    await prisma.passwordResetRequest.create({
      data: {
        identifier: parsed.data.identifier,
        status: "PENDING",
      },
    });

    return successResponse({
      submitted: true,
      message:
        "If an account matches those details, Clean Campus support will reach out via registered phone or email to verify and reset access.",
    });
  } catch (error) {
    console.error("Password reset persistence failed:", getErrorMessage(error));
    return errorResponse(
      "RESET_REQUEST_FAILED",
      "Unable to submit password reset request right now.",
      500,
    );
  }
}
