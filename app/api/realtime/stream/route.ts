import { createRealtimeStreamHandler } from "@/lib/realtime-auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export const GET = createRealtimeStreamHandler();
