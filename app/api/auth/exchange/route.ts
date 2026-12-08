import type { NextRequest } from "next/server";
import { createAuthExchangeHandler } from "@/lib/auth-exchange";

const handlePost = createAuthExchangeHandler();

export async function POST(request: NextRequest) {
  return handlePost(request);
}
