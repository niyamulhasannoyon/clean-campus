import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
} from "@/lib/api-response";
import {
  toCommunityErrorResponse,
  togglePostSave,
} from "@/lib/community-service";
import { authenticateRequest } from "@/lib/server-auth";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;

  const { id } = await context.params;
  try {
    const result = await togglePostSave({
      postId: id,
      viewer: {
        userId: auth.user.id,
        role: auth.user.role,
        departmentOrHall: auth.user.departmentOrHall,
        isSuspended: auth.rawUser.isSuspended,
      },
    });
    return successResponse(result);
  } catch (error) {
    const handled = toCommunityErrorResponse(error);
    if (handled) return handled;
    console.error("Failed to toggle post save:", getErrorMessage(error));
    return errorResponse("SAVE_FAILED", "Unable to update bookmark.", 500);
  }
}
