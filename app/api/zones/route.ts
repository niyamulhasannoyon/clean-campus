import { errorResponse, getErrorMessage, successResponse } from "@/lib/api-response";
import { getCachedActiveZones } from "@/lib/public-cache";

export async function GET() {
  try {
    const zones = await getCachedActiveZones();

    const response = successResponse({ zones });
    response.headers.set(
      "Cache-Control",
      "public, s-maxage=60, stale-while-revalidate=300",
    );
    response.headers.set("X-Content-Type-Options", "nosniff");
    return response;
  } catch (error) {
    console.error("Failed to fetch campus zones:", getErrorMessage(error));
    const response = errorResponse(
      "ZONES_FETCH_FAILED",
      "Unable to load campus zones.",
      500,
    );
    response.headers.set("Cache-Control", "no-store");
    return response;
  }
}
