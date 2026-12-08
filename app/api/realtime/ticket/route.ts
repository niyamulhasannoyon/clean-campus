import type { NextRequest } from "next/server";
import { createRealtimeTicketHandler } from "@/lib/realtime-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const handlePost = createRealtimeTicketHandler();

export async function POST(request: NextRequest) {
  return handlePost(request);
}
