import { z } from "zod";

export const bangladeshPhoneRegex = /^01[3-9]\d{8}$/;
const nameCharactersRegex = /^[\p{L}][\p{L}\s.'\u2019-]*$/u;
const emailLocalPartRegex = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/;
const emailDomainLabelRegex = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const emailTldRegex = /^(?:[a-z]{2,24}|xn--[a-z0-9]{2,})$/;

export function isValidEmailAddress(value: string): boolean {
  if (!value || value.length > 254 || value.includes("..")) {
    return false;
  }

  const parts = value.split("@");
  if (parts.length !== 2) {
    return false;
  }

  const [local, domain] = parts;
  if (
    !local ||
    local.length > 64 ||
    local.startsWith(".") ||
    local.endsWith(".") ||
    !emailLocalPartRegex.test(local)
  ) {
    return false;
  }

  if (!domain || domain.length > 253) {
    return false;
  }

  const labels = domain.split(".");
  if (labels.length < 2) {
    return false;
  }

  if (!labels.every((label) => emailDomainLabelRegex.test(label))) {
    return false;
  }

  const tld = labels[labels.length - 1];
  return emailTldRegex.test(tld);
}

/** Collapse extra whitespace inside user-entered text. */
export function normalizeWhitespace(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** Normalize Bangladesh phone formats (+8801..., 8801..., spaces/dashes) to 01XXXXXXXXX. */
export function normalizeBangladeshPhone(value: string): string {
  const compact = value.trim().replace(/[\s()-]/g, "");
  if (compact.startsWith("+880")) {
    return `0${compact.slice(4)}`;
  }
  if (compact.startsWith("880") && compact.length === 13) {
    return `0${compact.slice(3)}`;
  }
  return compact;
}

export const fullNameSchema = z
  .string()
  .transform(normalizeWhitespace)
  .pipe(
    z
      .string()
      .min(2, "Enter your full name (at least 2 characters)")
      .max(80, "Full name must be 80 characters or fewer")
      .refine(
        (value) => nameCharactersRegex.test(value),
        "Enter a valid name using letters only",
      )
      .refine(
        (value) => !/[.'\u2019-]{2,}/.test(value),
        "Avoid repeated punctuation in your name",
      )
      .refine(
        (value) => (value.match(/\p{L}/gu)?.length ?? 0) >= 2,
        "Full name must include at least 2 letters",
      ),
  );

export const phoneSchema = z
  .string()
  .transform(normalizeBangladeshPhone)
  .pipe(
    z
      .string()
      .regex(
        bangladeshPhoneRegex,
        "Enter a valid 11-digit Bangladesh number (013–019, e.g. 017XXXXXXXX)",
      ),
  );

export const emailSchema = z
  .string()
  .transform((value) => value.trim().toLowerCase())
  .pipe(
    z
      .string()
      .min(1, "Enter your email address")
      .max(254, "Email address must be 254 characters or fewer")
      .email("Enter a valid email address")
      .refine(
        isValidEmailAddress,
        "Enter a valid email address (e.g. name@example.com)",
      ),
  );

export const registrationPasswordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(72, "Password must be 72 characters or fewer")
  .refine((value) => !/\s/.test(value), "Password cannot contain spaces")
  .refine(
    (value) => /[a-z]/.test(value),
    "Include at least one lowercase letter (a–z)",
  )
  .refine(
    (value) => /[A-Z]/.test(value),
    "Include at least one uppercase letter (A–Z)",
  )
  .refine((value) => /\d/.test(value), "Include at least one number (0–9)")
  .refine(
    (value) => /[^A-Za-z0-9]/.test(value),
    "Include at least one special character (e.g. @, #, $)",
  );

export const optionalPhotoUrl = z
  .string()
  .trim()
  .max(1024, "Image URL is too long")
  .refine(
    (value) =>
      value === "" ||
      value.startsWith("/uploads/") ||
      value.startsWith("/api/uploads/") ||
      value.startsWith("https://"),
    "Image must be a valid uploaded URL (base64 data URIs are not allowed)",
  )
  .nullable()
  .optional();

export const staffShiftSchema = z.enum(["MORNING", "AFTERNOON", "FULL_DAY"]);

const commonRegistrationFields = {
  fullName: fullNameSchema,
  phone: phoneSchema,
  email: emailSchema,
  departmentOrHall: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().min(2, "Enter your department, hall, or unit").max(160)),
  studentOrStaffId: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().max(60))
    .optional()
    .or(z.literal("")),
  password: registrationPasswordSchema,
  confirmPassword: z.string().min(1, "Confirm your password"),
};

export const registerSchema = z
  .discriminatedUnion("role", [
    z.object({
      ...commonRegistrationFields,
      role: z.literal("MEMBER"),
      employeeCode: z.string().optional(),
      shift: staffShiftSchema.optional(),
      assignedZoneIds: z.array(z.string()).optional(),
    }),
    z.object({
      ...commonRegistrationFields,
      role: z.literal("STAFF"),
      employeeCode: z
        .string()
        .transform(normalizeWhitespace)
        .pipe(z.string().max(60))
        .optional()
        .or(z.literal("")),
      shift: staffShiftSchema.default("FULL_DAY"),
      assignedZoneIds: z.array(z.string().trim().min(1)).max(30).default([]),
    }),
  ])
  .superRefine((value, context) => {
    if (value.password !== value.confirmPassword) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "Passwords do not match",
      });
    }
  });

const identifierSchema = z
  .string()
  .trim()
  .min(1, "Enter your email or phone number")
  .transform((value) =>
    value.includes("@")
      ? value.toLowerCase()
      : normalizeBangladeshPhone(value),
  )
  .refine(
    (value) =>
      value.includes("@")
        ? emailSchema.safeParse(value).success
        : bangladeshPhoneRegex.test(value),
    "Enter a valid email address or 11-digit Bangladesh phone number",
  );

export const loginSchema = z.object({
  identifier: identifierSchema,
  password: z.string().min(1, "Enter your password"),
  rememberMe: z.boolean().default(false),
});

export const passwordResetRequestSchema = z.object({
  identifier: identifierSchema,
});

export const profileUpdateSchema = z.object({
  fullName: fullNameSchema.optional(),
  avatarUrl: optionalPhotoUrl,
  departmentOrHall: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().min(2, "Enter your department, hall, or unit").max(160))
    .optional(),
  studentOrStaffId: z
    .string()
    .transform(normalizeWhitespace)
    .pipe(z.string().max(60))
    .nullable()
    .optional(),
  shift: staffShiftSchema.optional(),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type RegisterFormInput = z.input<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type LoginFormInput = z.input<typeof loginSchema>;
export type PasswordResetRequestInput = z.infer<typeof passwordResetRequestSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
