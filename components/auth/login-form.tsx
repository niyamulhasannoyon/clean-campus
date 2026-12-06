"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  GraduationCap,
  LoaderCircle,
  Lock,
  Mail,
  Smartphone,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useAuth } from "@/components/auth/auth-provider";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { PasswordField } from "@/components/auth/password-field";
import { useLanguage } from "@/components/i18n/language-provider";
import { BroomIcon } from "@/components/mobile/native-welcome";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { apiFetch } from "@/lib/api-client";
import { getDashboardPathForRole } from "@/lib/geo";
import { triggerHaptic } from "@/lib/native";
import {
  loginSchema,
  passwordResetRequestSchema,
  type LoginFormInput,
  type LoginInput,
  type PasswordResetRequestInput,
} from "@/lib/validations/auth";
import type { AuthResponse } from "@/types/auth";

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  admin_unauthorized:
    "This Google account is not authorized for Clean Campus Admin access.",
  google_access_denied: "Google sign-in was cancelled.",
  google_invalid_state:
    "Google sign-in session expired. Please try again.",
  google_not_configured:
    "Google OAuth is not configured on this server.",
  google_email_unverified:
    "Your Google account email must be verified to sign in.",
  google_oauth_failed:
    "Unable to complete Google sign-in. Please try again.",
  google_token_exchange_failed:
    "Unable to verify Google authorization code. Please try again.",
  google_profile_failed:
    "Unable to read your Google profile. Please try again.",
  account_suspended:
    "This Clean Campus account has been suspended. Please contact Campus Admin.",
};

function detectIdentifierMode(value: string): "phone" | "email" | "unknown" {
  const trimmed = value.trim();
  if (!trimmed) return "unknown";
  if (trimmed.includes("@") || /[a-zA-Z]/.test(trimmed)) return "email";
  if (/^[\d+\s()-]+$/.test(trimmed)) return "phone";
  return "unknown";
}

function renderIdentifierLeadingIcon(mode: "phone" | "email" | "unknown") {
  if (mode === "phone") return <Smartphone size={17} />;
  if (mode === "email") return <Mail size={17} />;
  return <UserRound size={17} />;
}

function renderIdentifierLabelAction(mode: "phone" | "email" | "unknown") {
  if (mode === "unknown") {
    return (
      <span className="text-[11px] font-medium text-ledger-muted">
        BD phone or email
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-ledger-forest/25 bg-ledger-forest/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-ledger-accentInk">
      {mode === "phone" ? (
        <>
          <Smartphone size={10} aria-hidden="true" />
          Mobile
        </>
      ) : (
        <>
          <Mail size={10} aria-hidden="true" />
          Email
        </>
      )}
    </span>
  );
}

function resolveSafeNextPath(nextProp?: string | null): string | null {
  if (nextProp && nextProp.startsWith("/") && !nextProp.startsWith("//")) {
    return nextProp;
  }
  if (typeof window !== "undefined") {
    const raw = new URLSearchParams(window.location.search).get("next");
    if (raw && raw.startsWith("/") && !raw.startsWith("//")) {
      return raw;
    }
  }
  return null;
}

export function LoginForm({
  showAdminAccess = false,
  nextPath = null,
}: {
  showAdminAccess?: boolean;
  nextPath?: string | null;
}) {
  const router = useRouter();
  const { user, loading, setSession } = useAuth();
  const { lang, t } = useLanguage();
  const { showToast } = useToast();
  const [submitError, setSubmitError] = useState("");
  const [errorShakeKey, setErrorShakeKey] = useState(0);
  const [googleRedirecting, setGoogleRedirecting] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetNotice, setResetNotice] = useState("");
  const [resetError, setResetError] = useState("");
  const didAutoRedirectRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const errorCode = new URLSearchParams(window.location.search).get("error");
    if (!errorCode) return;
    const mappedMessage =
      GOOGLE_ERROR_MESSAGES[errorCode] ??
      (errorCode.startsWith("google_")
        ? "Unable to complete Google sign-in. Please try again."
        : "");
    if (mappedMessage) {
      setSubmitError(mappedMessage);
    }
  }, []);

  useEffect(() => {
    if (loading || !user || didAutoRedirectRef.current) return;
    if (typeof window !== "undefined") {
      const fromParam = new URLSearchParams(window.location.search).get("from");
      if (fromParam === "guard") return;
    }
    didAutoRedirectRef.current = true;
    const target = resolveSafeNextPath(nextPath) ?? getDashboardPathForRole(user.role);
    router.replace(target);
  }, [loading, user, router, nextPath]);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormInput, unknown, LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "", rememberMe: true },
  });

  const identifierValue = watch("identifier") ?? "";
  const identifierMode = detectIdentifierMode(identifierValue);

  const resetForm = useForm<PasswordResetRequestInput>({
    resolver: zodResolver(passwordResetRequestSchema),
    defaultValues: { identifier: "" },
  });

  const resetIdentifierValue = resetForm.watch("identifier") ?? "";
  const resetIdentifierMode = detectIdentifierMode(resetIdentifierValue);

  const onSubmit = async (values: LoginInput) => {
    setSubmitError("");
    try {
      const { response, result } = await apiFetch<AuthResponse>(
        "/api/auth/login",
        {
          method: "POST",
          body: JSON.stringify(values),
        },
      );
      if (!response.ok || !result.success || !result.data) {
        setSubmitError(result.error?.message ?? "Unable to sign in.");
        setErrorShakeKey((k) => k + 1);
        void triggerHaptic("error");
        return;
      }

      didAutoRedirectRef.current = true;
      void triggerHaptic("success");
      await setSession(result.data.user, result.data.token);
      const target =
        resolveSafeNextPath(nextPath) ??
        getDashboardPathForRole(result.data.user.role);
      router.replace(target);
    } catch {
      setSubmitError("Connection error. Check your internet and try again.");
      setErrorShakeKey((k) => k + 1);
      void triggerHaptic("error");
    }
  };

  const onInvalid = () => {
    void triggerHaptic("error");
  };

  const onResetSubmit = async (values: PasswordResetRequestInput) => {
    setResetError("");
    setResetNotice("");
    try {
      const { response, result } = await apiFetch<{
        submitted: boolean;
        message: string;
      }>("/api/auth/password-reset-request", {
        method: "POST",
        body: JSON.stringify(values),
      });
      if (!response.ok || !result.success || !result.data) {
        setResetError(result.error?.message ?? "Unable to submit request.");
        return;
      }
      setResetNotice(result.data.message);
      showToast({
        title: "Reset request logged",
        description: "Campus Admin will review and reset your password.",
      });
      resetForm.reset();
    } catch {
      setResetError("Connection error. Please try again.");
    }
  };

  const safeNext = resolveSafeNextPath(nextPath);

  return (
    <div className="eco-fade-up">
      <div className="mb-6">
        <h1 className="text-[28px] font-extrabold leading-tight tracking-[-0.03em] text-ledger-ink">
          {t.auth.loginTitle}
        </h1>
        <p className="mt-1 text-xs text-ledger-secondary">
          {t.auth.loginSubtitle}
        </p>
      </div>

      <form
        onSubmit={handleSubmit(onSubmit, onInvalid)}
        className="space-y-4"
        noValidate
      >
        <Field
          label={t.auth.phoneOrEmail}
          floatingLabel
          leadingIcon={renderIdentifierLeadingIcon(identifierMode)}
          inputMode={identifierMode === "phone" ? "tel" : "text"}
          autoComplete="username"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="next"
          error={errors.identifier?.message}
          {...register("identifier")}
        />

        <div>
          <PasswordField
            label={t.auth.password}
            floatingLabel
            leadingIcon={<Lock size={17} />}
            autoComplete="current-password"
            enterKeyHint="done"
            error={errors.password?.message}
            {...register("password")}
          />

          <div className="mt-1.5 flex items-center justify-between gap-2">
            <label className="flex min-h-[48px] cursor-pointer items-center gap-2 text-xs font-medium text-ledger-secondary">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-ledger-border bg-ledger-recessed accent-ledger-forest"
                {...register("rememberMe")}
              />
              {lang === "bn" ? "মনে রাখুন" : "Remember me"}
            </label>
            <button
              type="button"
              onClick={() => {
                setResetNotice("");
                setResetError("");
                setResetOpen(true);
              }}
              className="flex min-h-[48px] items-center rounded-xl px-2 text-xs font-semibold text-ledger-accentInk transition hover:bg-ledger-recessed active:scale-[0.98]"
            >
              {t.auth.forgotPassword}
            </button>
          </div>
        </div>

        {submitError ? (
          <div
            key={errorShakeKey}
            role="alert"
            className="eco-shake flex items-start gap-2.5 rounded-2xl border border-ledger-crimson/35 bg-ledger-crimson/10 px-3.5 py-3 text-xs font-medium text-ledger-crimson"
          >
            <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{submitError}</span>
          </div>
        ) : null}

        <Button
          type="submit"
          shimmer
          disabled={isSubmitting || googleRedirecting}
          className="group h-[52px] w-full text-[15px]"
        >
          {isSubmitting ? (
            <>
              <LoaderCircle size={17} className="animate-spin" />{" "}
              {t.auth.signingIn}
            </>
          ) : (
            <>
              {t.common.signIn}{" "}
              <ArrowRight
                size={17}
                className="transition-transform duration-150 group-hover:translate-x-0.5"
              />
            </>
          )}
        </Button>
      </form>

      <div className="mt-5">
        <GoogleSignInButton
          mode={showAdminAccess ? "admin" : "user"}
          nextPath={safeNext}
          disabled={isSubmitting}
          dividerLabel={showAdminAccess ? t.roles.ADMIN : t.common.or}
          onStart={() => setSubmitError("")}
          onRedirectStateChange={setGoogleRedirecting}
        />
      </div>

      <div className="mt-7 border-t border-ledger-border pt-5">
        <p className="text-center text-xs font-medium text-ledger-secondary">
          {t.auth.noAccountYet}{" "}
          <Link
            href="/register"
            className="font-bold text-ledger-accentInk hover:underline"
          >
            {t.common.createAccount}
          </Link>
        </p>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <Link
            href="/register?role=MEMBER"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-ledger-border bg-ledger-recessed/60 px-3 text-xs font-semibold text-ledger-secondary transition hover:border-ledger-forest/35 hover:bg-ledger-surface hover:text-ledger-ink active:scale-[0.98]"
          >
            <GraduationCap
              size={14}
              className="text-ledger-accentInk"
              aria-hidden="true"
            />
            <span>{t.roles.MEMBER}</span>
          </Link>
          <Link
            href="/register?role=STAFF"
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-ledger-border bg-ledger-recessed/60 px-3 text-xs font-semibold text-ledger-secondary transition hover:border-ledger-forest/35 hover:bg-ledger-surface hover:text-ledger-ink active:scale-[0.98]"
          >
            <BroomIcon
              size={14}
              className="text-ledger-accentInk"
            />
            <span>{t.roles.STAFF}</span>
          </Link>
        </div>
      </div>

      <BottomSheet
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={t.auth.resetPasswordTitle}
      >
        {resetNotice ? (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-2xl border border-ledger-forest/35 bg-ledger-forest/10 p-3.5">
              <CheckCircle2
                size={18}
                className="mt-0.5 shrink-0 text-ledger-accentInk"
              />
              <p className="text-xs leading-relaxed text-ledger-ink">
                {resetNotice}
              </p>
            </div>
            <Button
              variant="secondary"
              className="w-full"
              onClick={() => setResetOpen(false)}
            >
              {t.common.done}
            </Button>
          </div>
        ) : (
          <form
            onSubmit={resetForm.handleSubmit(onResetSubmit)}
            className="space-y-4"
            noValidate
          >
            <p className="text-xs leading-relaxed text-ledger-secondary">
              {t.auth.resetPasswordDesc}
            </p>
            <Field
              label={t.auth.phoneOrEmail}
              labelAction={renderIdentifierLabelAction(resetIdentifierMode)}
              placeholder={t.auth.phoneOrEmailPlaceholder}
              leadingIcon={renderIdentifierLeadingIcon(resetIdentifierMode)}
              inputMode={resetIdentifierMode === "phone" ? "tel" : "text"}
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              error={resetForm.formState.errors.identifier?.message}
              {...resetForm.register("identifier")}
            />
            {resetError ? (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-ledger-crimson/35 bg-ledger-crimson/10 px-3.5 py-2.5 text-xs font-medium text-ledger-crimson"
              >
                <AlertCircle size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>{resetError}</span>
              </p>
            ) : null}
            <Button
              type="submit"
              disabled={resetForm.formState.isSubmitting}
              className="w-full"
            >
              {resetForm.formState.isSubmitting ? (
                <>
                  <LoaderCircle size={16} className="animate-spin" />{" "}
                  {t.common.loading}
                </>
              ) : (
                t.auth.sendResetRequest
              )}
            </Button>
          </form>
        )}
      </BottomSheet>
    </div>
  );
}
