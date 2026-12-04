import { NextRequest } from "next/server";
import {
  errorResponse,
  getErrorMessage,
  successResponse,
} from "@/lib/api-response";
import { getAdminContentReports } from "@/lib/community-service";
import { authenticateRequest } from "@/lib/server-auth";

export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request, ["ADMIN"]);
  if (auth.error) return auth.error;

  try {
    const url = new URL(request.url);
    const statusParam = url.searchParams.get("status")?.trim().toUpperCase();
    const status =
      statusParam === "OPEN" ||
      statusParam === "DISMISSED" ||
      statusParam === "ACTIONED"
        ? statusParam
        : "ALL";
    const page = Math.max(1, Number(url.searchParams.get("page") ?? "1") || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number(url.searchParams.get("limit") ?? "20") || 20),
    );

    const data = await getAdminContentReports({ status, page, limit });
    return successResponse(data);
  } catch (error) {
    console.error("Failed to fetch admin reports:", getErrorMessage(error));
    return errorResponse("REPORTS_FETCH_FAILED", "Unable to load reports.", 500);
  }
}
