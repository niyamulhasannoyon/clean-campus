import { NextRequest, NextResponse } from "next/server";
import { buildHealthHeaders } from "@/lib/health-probe";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const headers = buildHealthHeaders(request.headers.get("origin"));
  return NextResponse.json(
    { status: "ok", ts: Date.now() },
    { status: 200, headers },
  );
}

export async function HEAD(request: NextRequest) {
  const headers = buildHealthHeaders(request.headers.get("origin"));
  return new NextResponse(null, { status: 200, headers });
}

export async function OPTIONS(request: NextRequest) {
  const headers = buildHealthHeaders(request.headers.get("origin"));
  return new NextResponse(null, { status: 204, headers });
}
