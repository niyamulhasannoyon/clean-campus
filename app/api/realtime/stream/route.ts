import { NextRequest } from "next/server";
import { getAuthTokenFromRequest, verifyAuthToken } from "@/lib/auth";
import {
  subscribeRealtimeEvents,
  type RealtimeEvent,
} from "@/lib/realtime-bus";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const queryToken = request.nextUrl.searchParams.get("token")?.trim() || null;
  const token = getAuthTokenFromRequest(request) ?? queryToken;

  if (!token) {
    return new Response("Unauthorized", { status: 401 });
  }

  let auth: { userId: string; role: string };
  try {
    auth = await verifyAuthToken(token);
  } catch {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const safeEnqueue = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
          cleanup?.();
        }
      };

      // Set fast 2s browser reconnect delay and initial connected event
      safeEnqueue("retry: 2000\n");
      safeEnqueue(
        `event: connected\ndata: ${JSON.stringify({ ts: Date.now() })}\n\n`,
      );

      const unsubscribe = subscribeRealtimeEvents((event: RealtimeEvent) => {
        if (
          event.type === "notifications:new" &&
          event.payload.userId !== auth.userId
        ) {
          return;
        }
        if (event.type === "admin:updated" && auth.role !== "ADMIN") {
          return;
        }

        safeEnqueue(
          `event: message\ndata: ${JSON.stringify(event)}\n\n`,
        );
      });

      const heartbeatId = setInterval(() => {
        safeEnqueue(": ping\n\n");
      }, 20_000);

      cleanup = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeatId);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      };

      request.signal.addEventListener("abort", () => {
        cleanup?.();
      });
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
