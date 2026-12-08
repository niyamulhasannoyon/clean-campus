import { NextRequest } from "next/server";
import { getAdminOverviewData } from "@/lib/admin-overview";
import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import { authenticateRequest } from "@/lib/server-auth";

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const overview = await getAdminOverviewData();
    const response = successResponse(overview);
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    console.error("Failed to fetch admin overview:", getErrorMessage(error));
    return errorResponse("ADMIN_FETCH_FAILED", "Unable to load admin data.", 500);
  }
}
