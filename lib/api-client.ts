"use client";

import {
  clearAuthToken,
  getAuthToken,
  saveAuthToken,
} from "@/lib/native";
import type { ApiResponse } from "@/types/auth";

function getApiBaseUrl(): string {
  if (typeof window !== "undefined") {
    const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
    if (configured) return configured.replace(/\/$/, "");
  }
  return "";
}

export const saveSessionToken = saveAuthToken;
export const getSessionToken = getAuthToken;
export const clearSessionToken = clearAuthToken;

function buildFallbackError<T>(status: number, fallbackMessage?: string): ApiResponse<T> {
  return {
    success: false,
    error: {
      code: status >= 500 ? "SERVER_ERROR" : "HTTP_ERROR",
      message:
        fallbackMessage ||
        (status >= 500
          ? `Server error (${status}). Please try again shortly.`
          : `Request failed (${status}).`),
    },
  };
}

export async function apiFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<{ response: Response; result: ApiResponse<T> }> {
  const token = await getSessionToken();
  const headers = new Headers(init.headers);

  if (token && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const isFormData =
    typeof FormData !== "undefined" && init.body instanceof FormData;
  if (!isFormData && init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const base = getApiBaseUrl();
  const url = path.startsWith("http") ? path : `${base}${path}`;

  const response = await fetch(url, {
    ...init,
    headers,
    credentials: "include",
  });

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("application/json")) {
    // Avoid SyntaxError crashes when gateways (502/504) or proxies return HTML/text
    try {
      await response.text();
    } catch {
      // Ignore body read error
    }
    return {
      response,
      result: buildFallbackError<T>(response.status),
    };
  }

  try {
    const result = (await response.json()) as ApiResponse<T>;
    if (typeof result !== "object" || result === null || typeof result.success !== "boolean") {
      return {
        response,
        result: buildFallbackError<T>(response.status),
      };
    }
    return { response, result };
  } catch {
    return {
      response,
      result: buildFallbackError<T>(response.status, "Invalid response from server."),
    };
  }
}
