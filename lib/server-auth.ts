import type { UserRole } from "@prisma/client";
import { NextRequest } from "next/server";
import { errorResponse } from "@/lib/api-response";
import {
  getAuthTokenFromRequest,
  getAuthTokenFromServer,
  verifyAuthToken,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { toPublicUser, type UserWithStaff } from "@/lib/user";
import type { User } from "@/types/auth";

export async function authenticateRequest(
  request: NextRequest | Request,
  allowedRoles?: UserRole[],
): Promise<
  | { user: User; rawUser: UserWithStaff; error?: never }
  | { user?: never; rawUser?: never; error: ReturnType<typeof errorResponse> }
> {
  const token = getAuthTokenFromRequest(request);
  if (!token) {
    return { error: errorResponse("UNAUTHENTICATED", "Sign in to continue.", 401) };
  }

  let userId: string;
  try {
    ({ userId } = await verifyAuthToken(token));
  } catch {
    return {
      error: errorResponse(
        "UNAUTHENTICATED",
        "Your session has expired. Please sign in again.",
        401,
      ),
    };
  }

  const rawUser = await prisma.user.findUnique({
    where: { id: userId },
    include: { staffProfile: true },
  });

  if (!rawUser) {
    return {
      error: errorResponse("UNAUTHENTICATED", "Your account could not be found.", 401),
    };
  }

  if (allowedRoles && !allowedRoles.includes(rawUser.role)) {
    return {
      error: errorResponse(
        "FORBIDDEN",
        "You do not have permission to perform this action.",
        403,
      ),
    };
  }

  return { user: toPublicUser(rawUser), rawUser };
}

export async function getAuthenticatedServerUser(): Promise<User | null> {
  const token = await getAuthTokenFromServer();
  if (!token) return null;

  try {
    const { userId } = await verifyAuthToken(token);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { staffProfile: true },
    });
    return user ? toPublicUser(user) : null;
  } catch {
    return null;
  }
}
