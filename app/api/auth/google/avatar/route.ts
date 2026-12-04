import type { NextRequest } from "next/server";
import { startGoogleOAuthRedirect } from "@/lib/google-oauth";

export async function GET(request: NextRequest) {
  return startGoogleOAuthRedirect(request, "avatar");
}
