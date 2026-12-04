import { NextRequest } from "next/server";
import { z } from "zod";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
  validationErrorResponse,
} from "@/lib/api-response";
import { prisma } from "@/lib/db";
import { authenticateRequest } from "@/lib/server-auth";

const registerPushSchema = z.object({
  token: z.string().trim().min(10).max(512),
  platform: z.string().trim().min(1).max(32).default("android"),
});

const unregisterPushSchema = z.object({
  token: z.string().trim().min(10).max(512),
});

export async function POST(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
  }

  const parsed = registerPushSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  const { token, platform } = parsed.data;

  try {
    const device = await prisma.pushDeviceToken.upsert({
      where: { token },
      update: {
        userId: auth.user.id,
        platform,
      },
      create: {
        userId: auth.user.id,
        token,
        platform,
      },
      select: {
        id: true,
        platform: true,
        updatedAt: true,
      },
    });

    return successResponse({ device }, 200);
  } catch (error) {
    console.error("Failed to register push token:", getErrorMessage(error));
    return errorResponse(
      "PUSH_REGISTER_FAILED",
      "Unable to register push notifications.",
      500,
    );
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  let body: unknown = null;
  const rawBody = await request.text();
  if (rawBody.trim()) {
    try {
      body = JSON.parse(rawBody);
    } catch {
      return errorResponse("INVALID_JSON", "Request body must be valid JSON.", 400);
    }
  } else {
    const queryToken = request.nextUrl.searchParams.get("token");
    if (queryToken) {
      body = { token: queryToken };
    }
  }

  const parsed = unregisterPushSchema.safeParse(body);
  if (!parsed.success) return validationErrorResponse(parsed.error);

  try {
    await prisma.pushDeviceToken.deleteMany({
      where: {
        token: parsed.data.token,
        userId: auth.user.id,
      },
    });

    return successResponse({ unregistered: true }, 200);
  } catch (error) {
    console.error("Failed to unregister push token:", getErrorMessage(error));
    return errorResponse(
      "PUSH_UNREGISTER_FAILED",
      "Unable to unregister push notifications.",
      500,
    );
  }
}
