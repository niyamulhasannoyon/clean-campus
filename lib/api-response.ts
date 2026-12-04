import { NextResponse } from "next/server";
import { ZodError } from "zod";
import type { ApiResponse } from "@/types/auth";

export function successResponse<T>(data: T, status = 200) {
  return NextResponse.json<ApiResponse<T>>(
    { success: true, data },
    { status },
  );
}

export function errorResponse(
  code: string,
  message: string,
  status: number,
  fieldErrors?: Record<string, string[]>,
) {
  return NextResponse.json<ApiResponse<never>>(
    {
      success: false,
      error: { code, message, ...(fieldErrors ? { fieldErrors } : {}) },
    },
    { status },
  );
}

export function validationErrorResponse(error: ZodError) {
  return errorResponse(
    "VALIDATION_ERROR",
    "Please check the highlighted fields.",
    400,
    error.flatten().fieldErrors as Record<string, string[]>,
  );
}

export function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Unexpected error";
}
