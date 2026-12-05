"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { useLanguage } from "@/components/i18n/language-provider";
import { isNativePlatform, openExternalUrl, triggerHaptic } from "@/lib/native";

export function GoogleLogoIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}

interface GoogleSignInButtonProps {
  mode?: "user" | "admin";
  nextPath?: string | null;
  disabled?: boolean;
  onStart?: () => void;
  onRedirectStateChange?: (redirecting: boolean) => void;
  dividerLabel?: string;
}

export function GoogleSignInButton({
  mode = "user",
  nextPath = null,
  disabled = false,
  onStart,
  onRedirectStateChange,
  dividerLabel,
}: GoogleSignInButtonProps) {
  const { lang, t } = useLanguage();
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    const handlePageShow = () => {
      setRedirecting(false);
      onRedirectStateChange?.(false);
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => window.removeEventListener("pageshow", handlePageShow);
  }, [onRedirectStateChange]);

  const safeNext =
    nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
      ? nextPath
      : null;

  const googleAuthPath =
    mode === "admin"
      ? "/api/auth/google/admin"
      : safeNext
        ? `/api/auth/google?next=${encodeURIComponent(safeNext)}`
        : "/api/auth/google";

  const label = redirecting
    ? lang === "bn"
      ? "Google-এ নেওয়া হচ্ছে..."
      : "Redirecting to Google..."
    : mode === "admin"
      ? lang === "bn"
        ? "Google দিয়ে লগইন (অ্যাডমিন)"
        : "Sign in with Google (Admin)"
      : t.auth.continueWithGoogle;

  const isDisabled = disabled || redirecting;

  return (
    <div>
      {dividerLabel !== undefined ? (
        <div className="relative flex items-center py-2">
          <div className="flex-grow border-t border-ledger-border" />
          <span className="mx-3 shrink-0 text-xs font-medium text-ledger-muted">
            {dividerLabel}
          </span>
          <div className="flex-grow border-t border-ledger-border" />
        </div>
      ) : null}

      <a
        href={isDisabled ? undefined : googleAuthPath}
        aria-disabled={isDisabled}
        onClick={(e) => {
          if (isDisabled) {
            e.preventDefault();
            return;
          }
          void triggerHaptic("light");
          onStart?.();
          setRedirecting(true);
          onRedirectStateChange?.(true);

          if (isNativePlatform() && typeof window !== "undefined") {
            e.preventDefault();
            const base =
              process.env.NEXT_PUBLIC_API_URL?.trim().replace(/\/$/, "") ||
              window.location.origin;
            const separator = googleAuthPath.includes("?") ? "&" : "?";
            void openExternalUrl(
              `${base}${googleAuthPath}${separator}platform=android`,
            );
            setTimeout(() => {
              setRedirecting(false);
              onRedirectStateChange?.(false);
            }, 1500);
          }
        }}
        className={`mt-2 inline-flex h-[48px] w-full items-center justify-center gap-2.5 rounded-2xl border border-ledger-border bg-ledger-surface px-4 text-sm font-semibold text-ledger-ink transition hover:bg-ledger-recessed active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ledger-ringFocus ${
          isDisabled ? "pointer-events-none opacity-65" : ""
        }`}
      >
        {redirecting ? <LoaderCircle size={17} className="animate-spin" /> : <GoogleLogoIcon />}
        <span>{label}</span>
      </a>
    </div>
  );
}
