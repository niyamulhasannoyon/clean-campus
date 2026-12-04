import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
} from "@/lib/api-response";
import { listUserNotifications } from "@/lib/community-service";
import { authenticateRequest } from "@/lib/server-auth";

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  const url = new URL(request.url);
  const cursor = url.searchParams.get("cursor")?.trim() || undefined;
  const rawLimit = Number(url.searchParams.get("limit") ?? "20");
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(30, Math.floor(rawLimit)))
    : 20;

  try {
    const data = await listUserNotifications({
      userId: auth.user.id,
      cursor,
      limit,
    });
    return successResponse(data);
  } catch (error) {
    console.error("Failed to fetch notifications:", getErrorMessage(error));
    return errorResponse(
      "NOTIFICATIONS_FETCH_FAILED",
      "Unable to load notifications.",
      500,
    );
  }
}
