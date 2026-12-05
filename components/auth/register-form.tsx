"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeInfo,
  Building2,
  Clock,
  GraduationCap,
  LoaderCircle,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { useAuth } from "@/components/auth/auth-provider";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { PasswordField } from "@/components/auth/password-field";
import { PasswordStrength } from "@/components/auth/password-strength";
import { RoleCard } from "@/components/auth/role-card";
import { StepProgress } from "@/components/auth/step-progress";
import { BroomIcon } from "@/components/mobile/native-welcome";
import { useLanguage } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";
import { Field, SelectField } from "@/components/ui/field";
import { apiFetch, saveSessionToken } from "@/lib/api-client";
import { DEPARTMENT_OR_HALL_PRESETS } from "@/lib/constants";
import { getDashboardPathForRole } from "@/lib/geo";
import { getShiftLabel } from "@/lib/i18n";
import { triggerHaptic } from "@/lib/native";
import {
  registerSchema,
  type RegisterFormInput,
  type RegisterInput,
} from "@/lib/validations/auth";
import type { AuthResponse, StaffShift } from "@/types/auth";
import type { CampusZoneItem } from "@/types/campus";

type RegistrationRole = "MEMBER" | "STAFF";

const QUICK_UNITS = DEPARTMENT_OR_HALL_PRESETS.slice(0, 6);
const SHIFTS: StaffShift[] = ["FULL_DAY", "MORNING", "AFTERNOON"];

function getStepForField(
  field: keyof RegisterInput,
  role: RegistrationRole,
): number {
  if (
    field === "fullName" ||
    field === "phone" ||
    field === "email" ||
    field === "role"
  ) {
    return 1;
  }
  if (field === "departmentOrHall" || field === "studentOrStaffId") {
    return 2;
  }
  if (
    role === "STAFF" &&
    (field === "employeeCode" ||
      field === "shift" ||
      field === "assignedZoneIds")
  ) {
    return 3;
  }
  return role === "STAFF" ? 4 : 3;
}

export function RegisterForm({
  initialRole,
}: {
  initialRole: RegistrationRole;
}) {
  const router = useRouter();
  const { setSession } = useAuth();
  const { lang, t } = useLanguage();
  const containerRef = useRef<HTMLElement>(null);

  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState<"forward" | "backward">("forward");
  const [submitError, setSubmitError] = useState("");
  const [errorShakeKey, setErrorShakeKey] = useState(0);
  const [isSuccess, setIsSuccess] = useState(false);
  const [zones, setZones] = useState<CampusZoneItem[]>([]);

  useEffect(() => {
    let active = true;
    void apiFetch<{ zones: CampusZoneItem[] }>("/api/zones")
      .then(({ result }) => {
        if (active && result.success && result.data?.zones) {
          setZones(result.data.zones);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const {
    register,
    handleSubmit,
    trigger,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormInput, unknown, RegisterInput>({
    resolver: zodResolver(registerSchema),
    mode: "onTouched",
    shouldUnregister: false,
    defaultValues: {
      role: initialRole,
      fullName: "",
      phone: "",
      email: "",
      departmentOrHall: "",
      studentOrStaffId: "",
      password: "",
      confirmPassword: "",
      employeeCode: "",
      shift: "FULL_DAY",
      assignedZoneIds: [],
    },
  });

  const role = watch("role");
  const fullName = watch("fullName");
  const phone = watch("phone");
  const departmentOrHall = watch("departmentOrHall");
  const assignedZoneIds = watch("assignedZoneIds") ?? [];
  const shift = watch("shift") ?? "FULL_DAY";
  const password = watch("password") ?? "";

  const stepLabels =
    role === "STAFF"
      ? lang === "bn"
        ? ["অ্যাকাউন্ট", "বিভাগ/হল", "জোন ও শিফট", "নিরাপত্তা"]
        : ["Account", "Campus Unit", "Zones & Shift", "Security"]
      : lang === "bn"
        ? ["অ্যাকাউন্ট", "বিভাগ/হল", "নিরাপত্তা"]
        : ["Account", "Campus Unit", "Security"];
  const totalSteps = stepLabels.length;
  const isFinalStep = step === totalSteps;
  const isStaffConfigStep = role === "STAFF" && step === 3;
  const isSecurityStep = step === totalSteps;

  const scrollToTop = () => {
    containerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const toggleZoneSelection = (zoneId: string) => {
    void triggerHaptic("light");
    const next = assignedZoneIds.includes(zoneId)
      ? assignedZoneIds.filter((id) => id !== zoneId)
      : [...assignedZoneIds, zoneId];
    setValue("assignedZoneIds", next, { shouldDirty: true });
  };

  const handleNextStep = async () => {
    setSubmitError("");
    let fieldsToValidate: (keyof RegisterFormInput)[] = [];

    if (step === 1) {
      fieldsToValidate = ["fullName", "phone", "email"];
    } else if (step === 2) {
      fieldsToValidate = ["departmentOrHall", "studentOrStaffId"];
    } else if (isStaffConfigStep) {
      fieldsToValidate = ["employeeCode", "shift"];
    }

    const valid = await trigger(fieldsToValidate, { shouldFocus: true });
    if (!valid) {
      void triggerHaptic("error");
      return;
    }

    void triggerHaptic("light");
    setDirection("forward");
    setStep((prev) => Math.min(totalSteps, prev + 1));
    scrollToTop();
  };

  const handlePrevStep = () => {
    setSubmitError("");
    void triggerHaptic("light");
    setDirection("backward");
    setStep((prev) => Math.max(1, prev - 1));
    scrollToTop();
  };

  const jumpToStep = (targetStep: number) => {
    if (targetStep === step) return;
    setDirection(targetStep < step ? "backward" : "forward");
    setStep(targetStep);
    void triggerHaptic("light");
  };

  const onSubmit = async (values: RegisterInput) => {
    setSubmitError("");
    try {
      const { response, result } = await apiFetch<AuthResponse>(
        "/api/auth/register",
        {
          method: "POST",
          body: JSON.stringify(values),
        },
      );

      if (!response.ok || !result.success || !result.data) {
        let earliestErrorStep: number | null = null;
        if (result.error?.fieldErrors) {
          Object.entries(result.error.fieldErrors).forEach(([name, messages]) => {
            if (messages?.[0]) {
              const fieldName = name as keyof RegisterInput;
              setError(fieldName, {
                type: "server",
                message: messages[0],
              });
              const target = getStepForField(fieldName, values.role);
              earliestErrorStep =
                earliestErrorStep === null
                  ? target
                  : Math.min(earliestErrorStep, target);
            }
          });
        }
        if (earliestErrorStep !== null && earliestErrorStep !== step) {
          setDirection(earliestErrorStep < step ? "backward" : "forward");
          setStep(earliestErrorStep);
        }
        setSubmitError(result.error?.message ?? "Unable to create your account.");
        setErrorShakeKey((k) => k + 1);
        void triggerHaptic("error");
        return;
      }

      const activeUser = result.data.user;
      const token = result.data.token;
      await saveSessionToken(token);

      setIsSuccess(true);
      void triggerHaptic("success");
      await setSession(activeUser, token);
      window.setTimeout(() => {
        router.replace(getDashboardPathForRole(activeUser.role));
      }, 650);
    } catch {
      setSubmitError("Connection error. Check your internet and try again.");
      setErrorShakeKey((k) => k + 1);
      void triggerHaptic("error");
    }
  };

  const onInvalid = () => {
    void triggerHaptic("error");
  };

  if (isSuccess) {
    return (
      <section className="eco-fade-up flex flex-col items-center py-10 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-ledger-forest/15 text-ledger-accentInk">
          <svg width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M5 13l4 4L19 7"
              stroke="currentColor"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="eco-check-stroke"
            />
          </svg>
        </div>
        <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-ledger-ink">
          {lang === "bn" ? "অ্যাকাউন্ট তৈরি হয়েছে" : "Account created"}
        </h1>
        <p className="mt-2 max-w-xs text-sm text-ledger-secondary">
          {role === "STAFF"
            ? lang === "bn"
              ? "আপনার প্রোফাইল তৈরি হয়েছে। ক্যাম্পাস অ্যাডমিন অনুমোদন করলে কাজ নিতে পারবেন।"
              : "Your cleaning staff profile is ready. Campus Admin will approve your account shortly."
            : lang === "bn"
              ? "ক্লিন ক্যাম্পাসে স্বাগতম! আপনার ড্যাশবোর্ডে নেওয়া হচ্ছে।"
              : "Welcome to Clean Campus. Taking you to your campus dashboard now."}
        </p>
      </section>
    );
  }

  const stepAnimClass =
    direction === "forward" ? "eco-step-forward" : "eco-step-backward";

  return (
    <section ref={containerRef} className="eco-fade-up">
      <div className="mb-3">
        <h1 className="text-[26px] font-extrabold leading-tight tracking-[-0.03em] text-ledger-ink">
          {t.auth.registerTitle}
        </h1>
      </div>

      <StepProgress
        currentStep={step}
        totalSteps={totalSteps}
        stepLabels={stepLabels}
      />

      <form
        onSubmit={handleSubmit(onSubmit, onInvalid)}
        className="mt-4 space-y-5"
        noValidate
      >
        <input type="hidden" {...register("role")} />

        {step === 1 ? (
          <div key="step-1" className={`${stepAnimClass} space-y-4`}>
            <fieldset>
              <legend className="mb-2 text-xs font-semibold text-ledger-secondary">
                {t.auth.roleSelectTitle}
              </legend>
              <div
                role="radiogroup"
                aria-label={t.auth.roleSelectTitle}
                className="grid grid-cols-2 gap-3"
              >
                <RoleCard
                  title={t.roles.MEMBER}
                  benefit={t.auth.memberRoleDesc}
                  icon={GraduationCap}
                  selected={role === "MEMBER"}
                  onSelect={() => {
                    void triggerHaptic("light");
                    setValue("role", "MEMBER", {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                  }}
                />
                <RoleCard
                  title={t.roles.STAFF}
                  benefit={t.auth.staffRoleDesc}
                  icon={BroomIcon}
                  selected={role === "STAFF"}
                  onSelect={() => {
                    void triggerHaptic("light");
                    setValue("role", "STAFF", {
                      shouldValidate: true,
                      shouldDirty: true,
                    });
                  }}
                />
              </div>
            </fieldset>

            <Field
              label={t.auth.fullName}
              floatingLabel
              leadingIcon={<UserRound size={17} />}
              autoComplete="name"
              enterKeyHint="next"
              error={errors.fullName?.message}
              {...register("fullName")}
            />

            <Field
              label={t.auth.phone}
              floatingLabel
              type="tel"
              leadingIcon={<Phone size={17} />}
              inputMode="tel"
              autoComplete="tel"
              enterKeyHint="next"
              error={errors.phone?.message}
              {...register("phone")}
            />

            <Field
              label={t.auth.emailOptional}
              floatingLabel
              type="email"
              leadingIcon={<Mail size={17} />}
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="done"
              error={errors.email?.message}
              {...register("email")}
            />
          </div>
        ) : null}

        {step === 2 ? (
          <div key="step-2" className={`${stepAnimClass} space-y-4`}>
            <Field
              label={t.auth.departmentOrHall}
              floatingLabel
              leadingIcon={<Building2 size={17} />}
              list="campus-unit-presets"
              enterKeyHint="next"
              error={errors.departmentOrHall?.message}
              {...register("departmentOrHall")}
            />
            <datalist id="campus-unit-presets">
              {DEPARTMENT_OR_HALL_PRESETS.map((preset) => (
                <option key={preset} value={preset} />
              ))}
            </datalist>

            <div>
              <p className="mb-2 text-[11px] font-semibold text-ledger-muted">
                {lang === "bn" ? "জনপ্রিয় বিভাগ বা হল" : "Quick campus units"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_UNITS.map((preset) => {
                  const selected = departmentOrHall === preset;
                  return (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        void triggerHaptic("light");
                        setValue("departmentOrHall", preset, {
                          shouldValidate: true,
                          shouldDirty: true,
                        });
                      }}
                      className={`min-h-[36px] rounded-full border px-3 text-xs font-medium transition active:scale-[0.97] ${
                        selected
                          ? "border-ledger-forest bg-ledger-forest/10 font-semibold text-ledger-accentInk"
                          : "border-ledger-border bg-ledger-recessed/70 text-ledger-secondary hover:border-ledger-forest/30 hover:text-ledger-ink"
                      }`}
                    >
                      {preset}
                    </button>
                  );
                })}
              </div>
            </div>

            <Field
              label={t.auth.studentOrStaffId}
              floatingLabel
              leadingIcon={<BadgeInfo size={17} />}
              enterKeyHint="done"
              error={errors.studentOrStaffId?.message}
              {...register("studentOrStaffId")}
            />
          </div>
        ) : null}

        {isStaffConfigStep ? (
          <div key="step-3-staff" className={`${stepAnimClass} space-y-4`}>
            <div className="flex items-start gap-2.5 rounded-2xl border border-ledger-glassBorder bg-ledger-forest/5 p-3.5 text-xs text-ledger-ink">
              <ShieldCheck
                size={18}
                className="mt-0.5 shrink-0 text-ledger-accentInk"
                aria-hidden="true"
              />
              <p className="font-semibold">
                {lang === "bn"
                  ? "কাজ শুরু করার আগে ক্যাম্পাস অ্যাডমিন আপনার অ্যাকাউন্ট অনুমোদন করবেন।"
                  : "Campus Admin reviews & approves your cleaning staff profile before you accept tasks."}
              </p>
            </div>

            <Field
              label={t.auth.employeeCode}
              floatingLabel
              leadingIcon={<BadgeInfo size={17} />}
              enterKeyHint="next"
              error={errors.employeeCode?.message}
              {...register("employeeCode")}
            />

            <SelectField
              label={t.auth.shiftLabel}
              value={shift}
              onChange={(e) =>
                setValue("shift", e.target.value as StaffShift, {
                  shouldDirty: true,
                })
              }
            >
              {SHIFTS.map((s) => (
                <option key={s} value={s}>
                  {getShiftLabel(s, lang)}
                </option>
              ))}
            </SelectField>

            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ledger-secondary">
                <Clock size={14} className="text-ledger-accentInk" />
                {t.auth.assignedZonesLabel}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {zones.map((z) => {
                  const selected = assignedZoneIds.includes(z.id);
                  return (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => toggleZoneSelection(z.id)}
                      className={`flex min-h-[44px] items-center justify-between rounded-xl border px-3 py-2 text-left text-xs transition active:scale-[0.98] ${
                        selected
                          ? "border-ledger-forest bg-ledger-forest/10 font-bold text-ledger-accentInk"
                          : "border-ledger-border bg-ledger-recessed/60 font-medium text-ledger-secondary"
                      }`}
                    >
                      <span className="truncate">
                        {z.code} · {lang === "bn" ? z.nameBn : z.nameEn}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-ledger-muted">
                {lang === "bn"
                  ? "খালি রাখলে অ্যাডমিন পরবর্তীতে জোন নির্ধারণ করে দেবেন।"
                  : "Leave empty if Campus Admin will assign your buildings."}
              </p>
            </div>
          </div>
        ) : null}

        {isSecurityStep ? (
          <div key="step-security" className={`${stepAnimClass} space-y-4`}>
            <div>
              <PasswordField
                label={t.auth.password}
                floatingLabel
                leadingIcon={<Lock size={17} />}
                autoComplete="new-password"
                enterKeyHint="next"
                error={errors.password?.message}
                {...register("password")}
              />
              <PasswordStrength password={password} />
            </div>

            <PasswordField
              label={t.auth.confirmPassword}
              floatingLabel
              leadingIcon={<Lock size={17} />}
              autoComplete="new-password"
              enterKeyHint="done"
              error={errors.confirmPassword?.message}
              {...register("confirmPassword")}
            />

            <div className="rounded-2xl border border-ledger-border bg-ledger-recessed/55 p-3.5 text-xs">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-bold text-ledger-ink">
                  {lang === "bn" ? "তথ্যের সারসংক্ষেপ" : "Profile summary"}
                </span>
                <button
                  type="button"
                  onClick={() => jumpToStep(1)}
                  className="font-semibold text-ledger-accentInk hover:underline"
                >
                  {t.common.edit}
                </button>
              </div>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                <div>
                  <dt className="text-ledger-muted">
                    {lang === "bn" ? "ভূমিকা" : "Role"}
                  </dt>
                  <dd className="font-semibold text-ledger-ink">
                    {role === "STAFF" ? t.roles.STAFF : t.roles.MEMBER}
                  </dd>
                </div>
                <div>
                  <dt className="text-ledger-muted">{t.auth.fullName}</dt>
                  <dd className="truncate font-semibold text-ledger-ink">
                    {fullName || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ledger-muted">
                    {lang === "bn" ? "মোবাইল" : "Phone"}
                  </dt>
                  <dd className="font-mono font-semibold text-ledger-ink">
                    {phone || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ledger-muted">{t.auth.departmentOrHall}</dt>
                  <dd className="truncate font-semibold text-ledger-ink">
                    {departmentOrHall || "—"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        ) : null}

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

        <div className="flex items-center gap-2.5 pt-1">
          {step > 1 ? (
            <Button
              type="button"
              variant="secondary"
              onClick={handlePrevStep}
              disabled={isSubmitting}
              className="h-[52px] px-4"
            >
              <ArrowLeft size={16} />
              {t.common.back}
            </Button>
          ) : null}

          {!isFinalStep ? (
            <Button
              type="button"
              onClick={handleNextStep}
              className="group h-[52px] flex-1 text-[15px]"
            >
              {t.common.next}
              <ArrowRight
                size={17}
                className="transition-transform duration-150 group-hover:translate-x-0.5"
              />
            </Button>
          ) : (
            <Button
              type="submit"
              shimmer
              disabled={isSubmitting}
              className="group h-[52px] flex-1 text-[15px]"
            >
              {isSubmitting ? (
                <>
                  <LoaderCircle size={17} className="animate-spin" />
                  {t.auth.creatingAccount}
                </>
              ) : (
                <>
                  {t.common.createAccount}
                  <ArrowRight
                    size={17}
                    className="transition-transform duration-150 group-hover:translate-x-0.5"
                  />
                </>
              )}
            </Button>
          )}
        </div>
      </form>

      {step === 1 && role === "MEMBER" ? (
        <div className="mt-4">
          <GoogleSignInButton
            mode="user"
            disabled={isSubmitting}
            dividerLabel={t.common.or}
            onStart={() => setSubmitError("")}
          />
        </div>
      ) : null}

      <div className="mt-6 border-t border-ledger-border pt-4 text-center text-xs text-ledger-secondary">
        {t.auth.alreadyHaveAccount}{" "}
        <Link
          href="/login"
          className="font-bold text-ledger-accentInk hover:underline"
        >
          {t.common.signIn}
        </Link>
      </div>
    </section>
  );
}
