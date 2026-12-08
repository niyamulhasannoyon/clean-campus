"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  apiFetch,
  clearSessionToken,
  saveSessionToken,
} from "@/lib/api-client";
import {
  clearPushToken,
  closeExternalBrowser,
  getPushToken,
  initNativeShell,
  isNativePlatform,
  registerAppUrlOpenListener,
  registerBackButtonListener,
} from "@/lib/native";
import type { User } from "@/types/auth";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  setUser: (user: User | null) => void;
  setSession: (user: User, token?: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void initNativeShell();
    return registerBackButtonListener(() => {
      const openDialog = document.querySelector(
        "dialog[open]",
      ) as HTMLDialogElement | null;
      if (openDialog) {
        openDialog.close();
        return true;
      }
      return false;
    });
  }, []);

  const refresh = useCallback(async () => {
    try {
      const { response, result } = await apiFetch<{ user: User }>("/api/auth/me");
      if (!response.ok || !result.success || !result.data) {
        if (response.status === 401) {
          await clearSessionToken();
        }
        setUser(null);
        return;
      }
      setUser(result.data.user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return registerAppUrlOpenListener((rawUrl) => {
      if (!rawUrl.startsWith("bd.cleancampus.app://auth/callback")) return;
      void closeExternalBrowser();
      try {
        const parsed = new URL(rawUrl);
        const code = parsed.searchParams.get("code")?.trim();
        const avatarUrl = parsed.searchParams.get("avatarUrl");
        const error = parsed.searchParams.get("error");
        if (avatarUrl) {
          void apiFetch<{ user: User }>("/api/profile", {
            method: "PATCH",
            body: JSON.stringify({ avatarUrl }),
          }).then(({ response, result }) => {
            if (response.ok && result.success && result.data) {
              setUser(result.data.user);
            }
          });
        } else if (code) {
          void apiFetch<{ user: User; token: string; redirect: string }>(
            "/api/auth/exchange",
            {
              method: "POST",
              body: JSON.stringify({ code }),
            },
          ).then(async ({ response, result }) => {
            if (response.ok && result.success && result.data) {
              await saveSessionToken(result.data.token);
              setUser(result.data.user);
              const rawRedirect = result.data.redirect;
              const safeRedirect =
                rawRedirect &&
                rawRedirect.startsWith("/") &&
                !rawRedirect.startsWith("//")
                  ? rawRedirect
                  : "/dashboard/member";
              if (typeof window !== "undefined") {
                window.location.replace(safeRedirect);
              }
            } else if (typeof window !== "undefined") {
              const errorCode =
                !result.success && result.error?.code
                  ? result.error.code
                  : "oauth_exchange_failed";
              window.location.replace(
                `/login?error=${encodeURIComponent(errorCode)}`,
              );
            }
          });
        } else if (error && typeof window !== "undefined") {
          window.location.replace(`/login?error=${encodeURIComponent(error)}`);
        }
      } catch {
        // Ignore malformed deep-link URLs
      }
    });
  }, [refresh]);

  const setSession = useCallback(async (nextUser: User, token?: string) => {
    if (token) {
      await saveSessionToken(token);
    }
    setUser(nextUser);
  }, []);

  const logout = useCallback(async () => {
    try {
      if (isNativePlatform()) {
        const pushToken = await getPushToken();
        if (pushToken) {
          await apiFetch("/api/push/register", {
            method: "DELETE",
            body: JSON.stringify({ token: pushToken }),
          }).catch(() => {});
          await clearPushToken();
        }
      }
      await apiFetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    } catch {
      // Proceed to clear local session state even if network request fails
    } finally {
      await clearSessionToken();
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{ user, loading, setUser, setSession, logout, refresh }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
}
