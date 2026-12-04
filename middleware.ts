import { NextRequest, NextResponse } from "next/server";
import { AUTH_COOKIE, getAuthTokenFromRequest, verifyAuthToken } from "@/lib/auth";
import { getDashboardPathForRole } from "@/lib/geo";

function isHybridWebViewRequest(request: NextRequest): boolean {
  const ua = request.headers.get("user-agent") ?? "";
  return ua.includes("; wv)") || ua.includes("Capacitor");
}

export async function middleware(request: NextRequest) {
  const isAdminRoute = request.nextUrl.pathname.startsWith("/admin");
  const token = getAuthTokenFromRequest(request);
  if (!token || !process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    // In hybrid Android WebView mode, auth tokens live in @capacitor/preferences
    // and are attached as Bearer headers on API calls, so let client RoleGuard verify.
    if (isHybridWebViewRequest(request)) {
      return NextResponse.next();
    }
    const loginUrl = new URL("/login?from=guard", request.url);
    if (isAdminRoute) {
      loginUrl.searchParams.set("admin", "1");
    }
    return NextResponse.redirect(loginUrl);
  }

  try {
    const { role } = await verifyAuthToken(token);
    const path = request.nextUrl.pathname;

    if (
      (path.startsWith("/dashboard/member") && role !== "MEMBER") ||
      (path.startsWith("/dashboard/staff") && role !== "STAFF") ||
      (path.startsWith("/admin") && role !== "ADMIN")
    ) {
      return NextResponse.redirect(
        new URL(getDashboardPathForRole(role), request.url),
      );
    }

    return NextResponse.next();
  } catch {
    const loginUrl = new URL("/login?from=expired", request.url);
    if (isAdminRoute) {
      loginUrl.searchParams.set("admin", "1");
    }
    const response = NextResponse.redirect(loginUrl);
    response.cookies.delete(AUTH_COOKIE);
    return response;
  }
}

export const config = {
  matcher: ["/dashboard/:path*", "/admin/:path*"],
};
